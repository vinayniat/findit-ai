import { AlertCircle, CheckCircle2, Lock, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api.js';

const CATEGORIES = [
  'Electronics',
  'Identification Cards',
  'Wallets',
  'Books',
  'Bags',
  'Accessories',
  'Clothing',
  'Other',
];

const FOUND_STATUSES = [
  'With Finder',
  'Campus Security Desk',
  'Student Union Office',
  'Library Front Desk',
  'Department Office',
];

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function ItemReportForm({ mode = 'lost' }) {
  const isFound = mode === 'found';
  const navigate = useNavigate();

  const [form, setForm] = useState({
    itemName: '',
    category: 'Electronics',
    description: '',
    dateTime: new Date().toISOString().slice(0, 16),
    location: '',
    distinctiveCharacteristics: '',
    additionalInfo: '',
    privateDetails: '',
    serialOrId: '',
    hiddenMarkings: '',
    contents: '',
    currentItemStatus: 'With Finder',
  });

  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [directUploads, setDirectUploads] = useState({});
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submissionResult, setSubmissionResult] = useState(null);

  const handleFieldChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const handleFilesSelected = (e) => {
    setError('');
    const chosen = Array.from(e.target.files || []);
    if (files.length + chosen.length > 4) {
      setError('You can attach up to 4 images per report.');
      return;
    }

    const validFiles = [];
    const newPreviews = [];
    for (const file of chosen) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError(`"${file.name}" is not supported. Only JPEG, PNG, and WEBP images are allowed.`);
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB limit.`);
        return;
      }
      validFiles.push(file);
      newPreviews.push({ name: file.name, size: file.size, url: URL.createObjectURL(file) });
    }

    setFiles((prev) => [...prev, ...validFiles]);
    setPreviews((prev) => [...prev, ...newPreviews]);
  };

  const removeImage = (index) => {
    const removed = files[index];
    URL.revokeObjectURL(previews[index]?.url);
    if (removed) {
      const key = `${removed.name}-${removed.size}-${removed.lastModified}`;
      setDirectUploads((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  /**
   * Uploads files directly to Cloudinary using a backend-signed request so
   * multi-image payloads bypass Vercel's 4.5 MB serverless body limit.
   * Falls back to null (multipart upload) when Cloudinary is not configured locally.
   */
  const uploadViaSignedCloudinary = async (targetFiles) => {
    if (!targetFiles.length) return [];

    const folder = isFound ? 'found-items' : 'lost-items';
    let sig;
    try {
      sig = await api.getCloudinarySignature(folder);
    } catch (err) {
      if (err.status === 503) {
        return null; // Local dev fallback without Cloudinary
      }
      throw err;
    }

    const updatedCache = { ...directUploads };
    const uploadedMeta = [];

    for (const file of targetFiles) {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (updatedCache[key]) {
        uploadedMeta.push(updatedCache[key]);
        continue;
      }

      const cloudForm = new FormData();
      cloudForm.append('file', file);
      cloudForm.append('api_key', sig.apiKey);
      cloudForm.append('timestamp', String(sig.timestamp));
      cloudForm.append('signature', sig.signature);
      cloudForm.append('folder', sig.folder);

      const resp = await fetch(sig.uploadUrl, { method: 'POST', body: cloudForm });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.secure_url || !data.public_id) {
        throw new Error(data.error?.message || 'Direct image upload to Cloudinary failed.');
      }

      const meta = {
        url: data.secure_url,
        publicId: data.public_id,
        mimeType: file.type,
        size: file.size,
      };
      updatedCache[key] = meta;
      uploadedMeta.push(meta);
    }

    setDirectUploads(updatedCache);
    return uploadedMeta;
  };

  const handleAnalyzeWithGemini = async () => {
    if (files.length === 0) {
      setError('Upload at least one image to run Gemini Image Detective analysis.');
      return;
    }
    setError('');
    setAnalyzing(true);
    try {
      const preUploaded = await uploadViaSignedCloudinary(files);
      let res;
      if (preUploaded) {
        res = await api.analyzeImages({
          preUploadedImages: preUploaded,
          hintText: `${form.itemName} ${form.description}`.trim(),
        });
      } else {
        const fd = new FormData();
        files.forEach((f) => fd.append('images', f));
        fd.append('hintText', `${form.itemName} ${form.description}`.trim());
        res = await api.analyzeImages(fd);
      }

      const analysis = res.analysis;
      setAiAnalysis(analysis);

      // Populate editable form fields cleanly without overwriting manual user edits if already filled
      setForm((prev) => ({
        ...prev,
        itemName: prev.itemName.trim() ? prev.itemName : analysis.item || '',
        category: CATEGORIES.includes(analysis.category) ? analysis.category : prev.category,
        description: prev.description.trim() ? prev.description : analysis.description || '',
        distinctiveCharacteristics: prev.distinctiveCharacteristics.trim()
          ? prev.distinctiveCharacteristics
          : [...(analysis.features || []), analysis.color !== 'Unknown' ? `Color: ${analysis.color}` : '']
              .filter(Boolean)
              .join(', '),
      }));
    } catch (err) {
      setError(err.message || 'Image analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const validate = () => {
    const errs = {};
    if (form.itemName.trim().length < 2) errs.itemName = 'Item name must be at least 2 characters.';
    if (form.description.trim().length < 10) errs.description = 'Description must be at least 10 characters.';
    if (!form.dateTime) errs.dateTime = 'Date and time are required.';
    if (form.location.trim().length < 2) errs.location = 'Location is required.';
    if (form.distinctiveCharacteristics.trim().length < 3) {
      errs.distinctiveCharacteristics = 'Please provide at least one distinctive characteristic.';
    }
    if (isFound && form.privateDetails.trim().length < 5) {
      errs.privateDetails = 'Private verification details (at least 5 characters) are required to protect ownership.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('itemName', form.itemName.trim());
      fd.append('category', form.category);
      fd.append('description', form.description.trim());
      fd.append(isFound ? 'foundAt' : 'lastSeenAt', new Date(form.dateTime).toISOString());
      fd.append('location', form.location.trim());
      fd.append('distinctiveCharacteristics', form.distinctiveCharacteristics.trim());

      if (isFound) {
        fd.append('privateDetails', form.privateDetails.trim());
        fd.append('serialOrId', form.serialOrId.trim());
        fd.append('hiddenMarkings', form.hiddenMarkings.trim());
        fd.append('contents', form.contents.trim());
        fd.append('currentItemStatus', form.currentItemStatus);
      } else {
        fd.append('additionalInfo', form.additionalInfo.trim());
      }

      if (aiAnalysis) {
        fd.append('aiAnalysisOverride', JSON.stringify(aiAnalysis));
      }

      const preUploaded = files.length > 0 ? await uploadViaSignedCloudinary(files) : [];
      if (preUploaded) {
        if (preUploaded.length > 0) {
          fd.append('preUploadedImages', JSON.stringify(preUploaded));
        }
      } else {
        files.forEach((f) => fd.append('images', f));
      }

      const res = isFound ? await api.createFoundItem(fd) : await api.createLostItem(fd);
      setSubmissionResult(res);
    } catch (err) {
      setError(err.message || 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submissionResult) {
    const { item, workflow } = submissionResult;
    return (
      <div className="glass-card mx-auto max-w-2xl rounded-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="font-display text-2xl font-bold text-white">
          {isFound ? 'Found Item Logged' : 'Lost Item Report Submitted'}
        </h2>
        <p className="mt-2 text-sm text-slate-300">
          Report ID: <span className="font-mono-code font-bold text-blue-300">{item.reportId}</span> · Workflow{' '}
          <span className="font-mono-code text-violet-300">{workflow.workflowRunId}</span>
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 text-left sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-400">Agent 1 (Image)</p>
            <p className="text-sm font-semibold text-white">
              {item.aiAnalysis?.category || item.category}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Agent 2 (Matches)</p>
            <p className="text-sm font-semibold text-blue-300">
              {workflow.matchesFound} candidate(s)
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Agent 4 (Alerts)</p>
            <p className="text-sm font-semibold text-violet-300">
              {workflow.notificationsSent} notification(s)
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => navigate('/matches')} className="btn-primary">
            View AI Match Results
          </button>
          <button type="button" onClick={() => navigate('/dashboard')} className="btn-secondary">
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Image Upload + Gemini Vision Intelligence */}
      <section className="glass-card rounded-2xl p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              1. Item Images &amp; Gemini Vision Detective
            </h2>
            <p className="text-xs text-slate-400">
              Upload up to 4 photos (JPEG, PNG, WEBP · max 5 MB each). Run AI Vision to extract structured traits and review them before submission.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAnalyzeWithGemini}
            disabled={analyzing || files.length === 0}
            className="btn-secondary shrink-0 text-xs"
          >
            <Sparkles className={`h-4 w-4 text-violet-400 ${analyzing ? 'animate-spin' : ''}`} />
            {analyzing ? 'Analyzing Image...' : 'Analyze with Gemini Vision'}
          </button>
        </div>

        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/50 p-6 text-center transition hover:border-blue-500/60">
          <UploadCloud className="mb-2 h-8 w-8 text-blue-400" aria-hidden="true" />
          <span className="text-sm font-medium text-slate-200">Click to select item photos</span>
          <span className="mt-1 text-xs text-slate-400">JPEG, PNG, or WEBP up to 5 MB</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFilesSelected}
            className="sr-only"
          />
        </label>

        {previews.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {previews.map((img, idx) => (
              <div key={img.url} className="group relative overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900">
                <img src={img.url} alt={`Preview ${idx + 1}`} className="h-28 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  aria-label={`Remove ${img.name}`}
                  className="absolute right-1.5 top-1.5 rounded-lg bg-slate-950/80 p-1 text-rose-300 hover:bg-rose-600 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {aiAnalysis && (
          <div className="mt-5 rounded-xl border border-violet-500/35 bg-violet-950/25 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
                <Sparkles className="h-3.5 w-3.5" />
                Image Detective Output (Editable Below)
              </span>
              <span className="rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-mono-code text-slate-300">
                {aiAnalysis.isFallback ? 'Dev Heuristic Fallback' : aiAnalysis.modelUsed}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[11px] text-slate-400">Detected Item</label>
                <input
                  type="text"
                  value={aiAnalysis.item || ''}
                  onChange={(e) => setAiAnalysis((p) => ({ ...p, item: e.target.value }))}
                  className="input-surface mt-1 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">Detected Color</label>
                <input
                  type="text"
                  value={aiAnalysis.color || ''}
                  onChange={(e) => setAiAnalysis((p) => ({ ...p, color: e.target.value }))}
                  className="input-surface mt-1 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">Visible Brand</label>
                <input
                  type="text"
                  value={aiAnalysis.brand || ''}
                  onChange={(e) => setAiAnalysis((p) => ({ ...p, brand: e.target.value }))}
                  className="input-surface mt-1 text-xs"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="text-[11px] text-slate-400">AI Visual Description (Editable)</label>
              <textarea
                rows={2}
                value={aiAnalysis.description || ''}
                onChange={(e) => setAiAnalysis((p) => ({ ...p, description: e.target.value }))}
                className="input-surface mt-1 text-xs"
              />
            </div>
          </div>
        )}
      </section>

      {/* Core Item Details */}
      <section className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-white">2. Core Item Details</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="itemName" className="block text-xs font-semibold text-slate-300">
              Item Name <span className="text-rose-400">*</span>
            </label>
            <input
              id="itemName"
              type="text"
              required
              placeholder="e.g., Sony WH-1000XM5 Wireless Headphones"
              value={form.itemName}
              onChange={(e) => handleFieldChange('itemName', e.target.value)}
              className="input-surface mt-1.5"
            />
            {fieldErrors.itemName && <p className="mt-1 text-xs text-rose-400">{fieldErrors.itemName}</p>}
          </div>

          <div>
            <label htmlFor="category" className="block text-xs font-semibold text-slate-300">
              Category <span className="text-rose-400">*</span>
            </label>
            <select
              id="category"
              value={form.category}
              onChange={(e) => handleFieldChange('category', e.target.value)}
              className="input-surface mt-1.5"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="bg-slate-900">
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dateTime" className="block text-xs font-semibold text-slate-300">
              {isFound ? 'Found Date & Time' : 'Last Seen Date & Time'} <span className="text-rose-400">*</span>
            </label>
            <input
              id="dateTime"
              type="datetime-local"
              required
              value={form.dateTime}
              onChange={(e) => handleFieldChange('dateTime', e.target.value)}
              className="input-surface mt-1.5"
            />
            {fieldErrors.dateTime && <p className="mt-1 text-xs text-rose-400">{fieldErrors.dateTime}</p>}
          </div>

          <div>
            <label htmlFor="location" className="block text-xs font-semibold text-slate-300">
              {isFound ? 'Found Location' : 'Last Seen Location'} <span className="text-rose-400">*</span>
            </label>
            <input
              id="location"
              type="text"
              required
              placeholder="e.g., Central Library 3rd Floor Study Wing"
              value={form.location}
              onChange={(e) => handleFieldChange('location', e.target.value)}
              className="input-surface mt-1.5"
            />
            {fieldErrors.location && <p className="mt-1 text-xs text-rose-400">{fieldErrors.location}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="description" className="block text-xs font-semibold text-slate-300">
            Detailed Description <span className="text-rose-400">*</span>
          </label>
          <textarea
            id="description"
            rows={3}
            required
            placeholder="Describe appearance, color, material, model, and condition..."
            value={form.description}
            onChange={(e) => handleFieldChange('description', e.target.value)}
            className="input-surface mt-1.5"
          />
          {fieldErrors.description && <p className="mt-1 text-xs text-rose-400">{fieldErrors.description}</p>}
        </div>

        <div>
          <label htmlFor="distinctiveCharacteristics" className="block text-xs font-semibold text-slate-300">
            {isFound ? 'Public Summary Characteristics' : 'Distinctive Characteristics'}{' '}
            <span className="text-rose-400">*</span>
          </label>
          <input
            id="distinctiveCharacteristics"
            type="text"
            required
            placeholder={
              isFound
                ? 'High-level public cues only (avoid revealing secret marks here)'
                : 'Stickers, scratches, engravings, keychain, unique marks...'
            }
            value={form.distinctiveCharacteristics}
            onChange={(e) => handleFieldChange('distinctiveCharacteristics', e.target.value)}
            className="input-surface mt-1.5"
          />
          {fieldErrors.distinctiveCharacteristics && (
            <p className="mt-1 text-xs text-rose-400">{fieldErrors.distinctiveCharacteristics}</p>
          )}
        </div>

        {!isFound ? (
          <div>
            <label htmlFor="additionalInfo" className="block text-xs font-semibold text-slate-300">
              Optional Additional Information
            </label>
            <textarea
              id="additionalInfo"
              rows={2}
              placeholder="Any helpful context (e.g., class attended before noticing item missing)..."
              value={form.additionalInfo}
              onChange={(e) => handleFieldChange('additionalInfo', e.target.value)}
              className="input-surface mt-1.5"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="currentItemStatus" className="block text-xs font-semibold text-slate-300">
              Current Item Custody / Status <span className="text-rose-400">*</span>
            </label>
            <select
              id="currentItemStatus"
              value={form.currentItemStatus}
              onChange={(e) => handleFieldChange('currentItemStatus', e.target.value)}
              className="input-surface mt-1.5"
            >
              {FOUND_STATUSES.map((s) => (
                <option key={s} value={s} className="bg-slate-900">
                  {s}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {isFound && (
        <section className="glass-card rounded-2xl border-emerald-500/30 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-300">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                3. Private Ownership Verification Vault
              </h2>
              <p className="text-xs text-slate-300">
                These details are encrypted/stored privately and are NEVER shown on public browse listings. Agent 3 uses them to generate ownership verification questions.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="privateDetails" className="block text-xs font-semibold text-slate-300">
              Private Identifying Details <span className="text-rose-400">*</span>
            </label>
            <textarea
              id="privateDetails"
              rows={3}
              required
              placeholder="Secret markings, lock screen image, exact contents inside wallet/bag, serial digits..."
              value={form.privateDetails}
              onChange={(e) => handleFieldChange('privateDetails', e.target.value)}
              className="input-surface mt-1.5"
            />
            {fieldErrors.privateDetails && (
              <p className="mt-1 text-xs text-rose-400">{fieldErrors.privateDetails}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="serialOrId" className="block text-xs font-semibold text-slate-300">
                Serial / Card ID (Private)
              </label>
              <input
                id="serialOrId"
                type="text"
                placeholder="Last 4 digits or serial"
                value={form.serialOrId}
                onChange={(e) => handleFieldChange('serialOrId', e.target.value)}
                className="input-surface mt-1.5"
              />
            </div>
            <div>
              <label htmlFor="hiddenMarkings" className="block text-xs font-semibold text-slate-300">
                Hidden Markings (Private)
              </label>
              <input
                id="hiddenMarkings"
                type="text"
                placeholder="Engraving, sticker, tear"
                value={form.hiddenMarkings}
                onChange={(e) => handleFieldChange('hiddenMarkings', e.target.value)}
                className="input-surface mt-1.5"
              />
            </div>
            <div>
              <label htmlFor="contents" className="block text-xs font-semibold text-slate-300">
                Associated Contents (Private)
              </label>
              <input
                id="contents"
                type="text"
                placeholder="Cables, cards, keys inside"
                value={form.contents}
                onChange={(e) => handleFieldChange('contents', e.target.value)}
                className="input-surface mt-1.5"
              />
            </div>
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={() => navigate(-1)} disabled={submitting} className="btn-secondary">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting
            ? 'Running Multi-Agent AI Pipeline...'
            : isFound
            ? 'Submit Found Report & Trigger AI Match'
            : 'Submit Lost Report & Trigger AI Match'}
        </button>
      </div>
    </form>
  );
}
