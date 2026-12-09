import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  Lock,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';

const WEIGHT_PILLARS = [
  { label: 'Visual & Image Similarity', weight: '30%', color: 'bg-blue-500' },
  { label: 'Semantic Description Match', weight: '25%', color: 'bg-violet-500' },
  { label: 'Category Alignment', weight: '15%', color: 'bg-cyan-500' },
  { label: 'Campus Location Proximity', weight: '15%', color: 'bg-indigo-500' },
  { label: 'Timestamp Compatibility', weight: '10%', color: 'bg-fuchsia-500' },
  { label: 'Distinctive Characteristics', weight: '5%', color: 'bg-emerald-500' },
];

export function LandingPage() {
  const [stats, setStats] = useState({
    totalLost: 0,
    totalFound: 0,
    totalMatches: 0,
    recoveredCount: 0,
    matchRate: 0,
  });

  useEffect(() => {
    api
      .getPublicStats()
      .then((data) => setStats(data))
      .catch(() => {});
  }, []);

  return (
    <div className="overflow-hidden">
      {/* Hero Section */}
      <section className="relative mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-blue-300">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
              Powered by Google Gemini 4 Vision &amp; Multi-Agent Orchestration
            </div>

            <h1 className="font-display mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
              FindIt AI —{' '}
              <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                The Lost &amp; Found Detective
              </span>
            </h1>

            <p className="mt-4 text-xl font-semibold text-violet-200">
              &ldquo;Lost Something? Let AI Find It.&rdquo;
            </p>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">
              An intelligent campus recovery platform that analyzes item photos, understands semantic descriptions,
              cross-references campus locations and timelines, and protects true owners through private multi-agent
              verification.
            </p>

            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link to="/report-lost" className="btn-primary px-6 py-3 text-sm">
                Report Lost Item <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/report-found" className="btn-secondary px-6 py-3 text-sm">
                Report Found Item
              </Link>
              <Link
                to="/browse"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700/70 px-5 py-3 text-sm font-semibold text-slate-200 hover:border-blue-400/50 hover:text-white"
              >
                <Search className="h-4 w-4 text-blue-400" aria-hidden="true" />
                Browse Active Items
              </Link>
            </div>
          </motion.div>

          {/* Hero Visual: Live Multi-Agent Pipeline Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="glass-card relative rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between border-b border-slate-700/60 pb-3">
                <div className="flex items-center gap-2">
                  <Radar className="h-5 w-5 text-blue-400" aria-hidden="true" />
                  <span className="font-display text-sm font-bold text-white">
                    4-Agent Autonomous Detective Pipeline
                  </span>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Active
                </span>
              </div>

              <div className="space-y-3">
                {[
                  {
                    step: 'Agent 1 · Image Detective',
                    desc: 'Extracts color, brand, features & multimodal embeddings without hallucination.',
                    icon: Camera,
                    tone: 'text-blue-300 bg-blue-500/15',
                  },
                  {
                    step: 'Agent 2 · Matching Detective',
                    desc: 'Scores visual, semantic, location & timestamp signals (0–100 confidence).',
                    icon: Cpu,
                    tone: 'text-violet-300 bg-violet-500/15',
                  },
                  {
                    step: 'Agent 3 · Ownership Verifier',
                    desc: 'Generates 3–5 zero-leak questions from private vault attributes.',
                    icon: Lock,
                    tone: 'text-cyan-300 bg-cyan-500/15',
                  },
                  {
                    step: 'Agent 4 · Recovery Coordinator',
                    desc: 'Notifies owners & escalates verified claims for human-assisted handoff.',
                    icon: ShieldCheck,
                    tone: 'text-emerald-300 bg-emerald-500/15',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.step}
                      className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-950/55 p-3"
                    >
                      <div className={`rounded-lg p-2 ${item.tone}`}>
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">{item.step}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Live Statistics Section */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8" aria-label="Platform Statistics">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: 'Lost Items Reported', value: stats.totalLost, accent: 'text-blue-300' },
            { label: 'Found Items Logged', value: stats.totalFound, accent: 'text-violet-300' },
            { label: 'AI Matches Identified', value: stats.totalMatches, accent: 'text-cyan-300' },
            { label: 'Items Recovered', value: stats.recoveredCount, accent: 'text-emerald-300' },
          ].map((stat) => (
            <div key={stat.label} className="glass-card rounded-2xl p-5 text-center">
              <p className={`font-display text-3xl font-bold ${stat.accent}`}>{stat.value}</p>
              <p className="mt-1 text-xs font-medium text-slate-400">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold text-white">How FindIt AI Works</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-400">
            Deterministic workflow orchestration ensures every report moves safely from image inspection to verified campus handoff.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-4">
          {[
            {
              num: '01',
              title: 'Submit & Inspect',
              text: 'Upload photos of a lost or found item. Gemini Vision extracts attributes you can review before submitting.',
            },
            {
              num: '02',
              title: 'Multi-Signal Matching',
              text: 'Matching Detective compares visual embeddings, descriptions, campus locations, and timelines.',
            },
            {
              num: '03',
              title: 'Private Verification',
              text: 'Ownership Verification Agent asks 3–5 targeted questions based on hidden details kept out of public view.',
            },
            {
              num: '04',
              title: 'Admin-Approved Recovery',
              text: 'Administrators review verification scores, approve recovery, and issue a secure handoff code.',
            },
          ].map((step) => (
            <div key={step.num} className="glass-card glass-card-hover rounded-2xl p-6">
              <span className="font-mono-code text-xs font-bold text-blue-400">STEP {step.num}</span>
              <h3 className="font-display mt-2 text-lg font-bold text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Weighted AI Matching Explanation + Features */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="glass-card rounded-3xl p-7">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-300">
              <Zap className="h-4 w-4" aria-hidden="true" />
              Transparent AI Scoring
            </div>
            <h2 className="font-display mt-2 text-2xl font-bold text-white">
              Configurable 6-Signal Matching Engine
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Every candidate pair receives a 0–100 confidence score with explainable strengths and conflicts. High
              confidence never auto-confirms ownership—verification is always required.
            </p>
            <div className="mt-6 space-y-3">
              {WEIGHT_PILLARS.map((p) => (
                <div key={p.label}>
                  <div className="flex justify-between text-xs font-medium text-slate-200">
                    <span>{p.label}</span>
                    <span className="font-mono-code text-blue-300">{p.weight}</span>
                  </div>
                  <div className="mt-1 h-2 w-full rounded-full bg-slate-800">
                    <div className={`h-full rounded-full ${p.color}`} style={{ width: p.weight }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card rounded-3xl p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                <Bot className="h-4 w-4" aria-hidden="true" />
                Enterprise Campus Safeguards
              </div>
              <h2 className="font-display mt-2 text-2xl font-bold text-white">
                Built for Real Security &amp; Accuracy
              </h2>
              <ul className="mt-5 space-y-3.5 text-sm text-slate-300">
                {[
                  'Private Verification Vault prevents public exposure of serial numbers, markings, and wallet contents.',
                  'Zero-hallucination Gemini Vision prompts only extract clearly visible attributes.',
                  'Role-based Admin Control Center with live Agent execution logs and fraud flagging.',
                  'Firebase Auth & Storage integration with Cloud Run production readiness.',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-800 pt-5">
              <Link to="/auth" className="btn-primary text-sm">
                Launch Detective Console
              </Link>
              <Link to="/analytics" className="btn-secondary text-sm">
                Explore Live Analytics
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
