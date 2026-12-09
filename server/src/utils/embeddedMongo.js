import { BSON } from 'bson';
import crypto from 'node:crypto';
import net from 'node:net';

const OP_REPLY = 1;
const OP_QUERY = 2004;
const OP_MSG = 2013;

function getPath(obj, dotPath) {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = String(dotPath).split('.');
  let curr = obj;
  for (const p of parts) {
    if (curr == null) return undefined;
    curr = curr[p];
  }
  return curr;
}

function setPath(obj, dotPath, val) {
  const parts = String(dotPath).split('.');
  let curr = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (!curr[parts[i]] || typeof curr[parts[i]] !== 'object') {
      curr[parts[i]] = {};
    }
    curr = curr[parts[i]];
  }
  curr[parts[parts.length - 1]] = val;
}

function valuesEqual(a, b) {
  if (a === b) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a && b && typeof a.toHexString === 'function' && typeof b.toHexString === 'function') {
    return a.toHexString() === b.toHexString();
  }
  if (a && b && typeof a.toString === 'function' && typeof b.toString === 'function') {
    if (a._bsontype === 'ObjectId' || b._bsontype === 'ObjectId') {
      return a.toString() === b.toString();
    }
  }
  return false;
}

function matchesCondition(docVal, cond) {
  if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date) && !(cond instanceof RegExp) && !cond._bsontype) {
    const ops = Object.keys(cond);
    const hasOperator = ops.some((k) => k.startsWith('$'));
    if (hasOperator) {
      for (const op of ops) {
        const target = cond[op];
        if (op === '$eq') {
          if (!valuesEqual(docVal, target)) return false;
        } else if (op === '$ne') {
          if (Array.isArray(docVal) ? docVal.some((v) => valuesEqual(v, target)) : valuesEqual(docVal, target)) {
            return false;
          }
        } else if (op === '$in') {
          const list = Array.isArray(target) ? target : [];
          if (Array.isArray(docVal)) {
            if (!docVal.some((v) => list.some((item) => valuesEqual(v, item)))) return false;
          } else if (!list.some((item) => valuesEqual(docVal, item))) {
            return false;
          }
        } else if (op === '$nin') {
          const list = Array.isArray(target) ? target : [];
          if (list.some((item) => valuesEqual(docVal, item))) return false;
        } else if (op === '$gte') {
          if (docVal == null || new Date(docVal).valueOf() < new Date(target).valueOf()) {
            if (typeof docVal !== 'number' || docVal < target) return false;
          }
        } else if (op === '$gt') {
          if (docVal == null || (typeof docVal === 'number' ? docVal <= target : new Date(docVal).valueOf() <= new Date(target).valueOf())) {
            return false;
          }
        } else if (op === '$lte') {
          if (docVal == null || (typeof docVal === 'number' ? docVal > target : new Date(docVal).valueOf() > new Date(target).valueOf())) {
            return false;
          }
        } else if (op === '$lt') {
          if (docVal == null || (typeof docVal === 'number' ? docVal >= target : new Date(docVal).valueOf() >= new Date(target).valueOf())) {
            return false;
          }
        } else if (op === '$regex') {
          const flags = cond.$options || '';
          const rx = target instanceof RegExp ? target : new RegExp(target, flags);
          if (!rx.test(String(docVal ?? ''))) return false;
        } else if (op === '$exists') {
          const exists = docVal !== undefined;
          if (Boolean(target) !== exists) return false;
        }
      }
      return true;
    }
  }

  if (cond instanceof RegExp) {
    return cond.test(String(docVal ?? ''));
  }

  if (Array.isArray(docVal)) {
    return docVal.some((v) => valuesEqual(v, cond));
  }
  return valuesEqual(docVal, cond);
}

function matchesFilter(doc, filter = {}) {
  if (!filter || Object.keys(filter).length === 0) return true;
  for (const [key, val] of Object.entries(filter)) {
    if (key === '$or') {
      if (!Array.isArray(val) || !val.some((sub) => matchesFilter(doc, sub))) return false;
    } else if (key === '$and') {
      if (!Array.isArray(val) || !val.every((sub) => matchesFilter(doc, sub))) return false;
    } else {
      const docVal = getPath(doc, key);
      if (!matchesCondition(docVal, val)) return false;
    }
  }
  return true;
}

function applyProjection(doc, projection) {
  if (!projection || Object.keys(projection).length === 0) return structuredCloneSafe(doc);
  const entries = Object.entries(projection).filter(([k]) => k !== '_id');
  const isInclusion = entries.some(([, v]) => v === 1 || v === true);
  const isExclusion = entries.some(([, v]) => v === 0 || v === false);

  if (isInclusion) {
    const out = {};
    if (projection._id !== 0) out._id = doc._id;
    for (const [k, v] of entries) {
      if (v) {
        const val = getPath(doc, k);
        if (val !== undefined) setPath(out, k, structuredCloneSafe(val));
      }
    }
    return out;
  }

  if (isExclusion || projection._id === 0) {
    const out = structuredCloneSafe(doc);
    if (projection._id === 0) delete out._id;
    for (const [k, v] of entries) {
      if (v === 0 || v === false) {
        const parts = k.split('.');
        let curr = out;
        for (let i = 0; i < parts.length - 1; i += 1) curr = curr?.[parts[i]];
        if (curr && typeof curr === 'object') delete curr[parts[parts.length - 1]];
      }
    }
    return out;
  }

  return structuredCloneSafe(doc);
}

function structuredCloneSafe(obj) {
  return BSON.deserialize(BSON.serialize({ v: obj }), { promoteValues: true }).v;
}

function applyUpdate(doc, update = {}, isInsert = false) {
  const keys = Object.keys(update);
  const hasOps = keys.some((k) => k.startsWith('$'));
  if (!hasOps) {
    return { ...update, _id: doc._id };
  }

  const next = structuredCloneSafe(doc);
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      setPath(next, k, structuredCloneSafe(v));
    }
  }
  if (isInsert && update.$setOnInsert) {
    for (const [k, v] of Object.entries(update.$setOnInsert)) {
      setPath(next, k, structuredCloneSafe(v));
    }
  }
  if (update.$unset) {
    for (const k of Object.keys(update.$unset)) {
      delete next[k];
    }
  }
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      const curr = Number(getPath(next, k) || 0);
      setPath(next, k, curr + Number(v));
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      const arr = Array.isArray(getPath(next, k)) ? getPath(next, k) : [];
      if (v && typeof v === 'object' && Array.isArray(v.$each)) {
        arr.push(...v.$each.map(structuredCloneSafe));
      } else {
        arr.push(structuredCloneSafe(v));
      }
      setPath(next, k, arr);
    }
  }
  return next;
}

function compareValues(a, b) {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function sortDocs(docs, sortSpec = {}) {
  const entries = Object.entries(sortSpec);
  if (entries.length === 0) return docs;
  return [...docs].sort((da, db) => {
    for (const [field, dir] of entries) {
      const cmp = compareValues(getPath(da, field), getPath(db, field));
      if (cmp !== 0) return dir < 0 ? -cmp : cmp;
    }
    return 0;
  });
}

function buildOpMsgReply(responseTo, doc) {
  const payload = BSON.serialize(doc);
  const totalLen = 16 + 4 + 1 + payload.length;
  const buf = Buffer.allocUnsafe(totalLen);
  buf.writeInt32LE(totalLen, 0);
  buf.writeInt32LE(Math.floor(Math.random() * 1e6), 4);
  buf.writeInt32LE(responseTo, 8);
  buf.writeInt32LE(OP_MSG, 12);
  buf.writeUInt32LE(0, 16); // flags
  buf.writeUInt8(0, 20); // section kind 0
  payload.copy(buf, 21);
  return buf;
}

function buildOpQueryReply(responseTo, doc) {
  const payload = BSON.serialize(doc);
  const totalLen = 36 + payload.length;
  const buf = Buffer.allocUnsafe(totalLen);
  buf.writeInt32LE(totalLen, 0);
  buf.writeInt32LE(Math.floor(Math.random() * 1e6), 4);
  buf.writeInt32LE(responseTo, 8);
  buf.writeInt32LE(OP_REPLY, 12);
  buf.writeInt32LE(8, 16); // responseFlags
  buf.writeBigInt64LE(0n, 20); // cursorID
  buf.writeInt32LE(0, 28); // startingFrom
  buf.writeInt32LE(1, 32); // numberReturned
  payload.copy(buf, 36);
  return buf;
}

export async function startEmbeddedMongo() {
  const collections = new Map();
  const uniqueIndexes = new Map();

  const getCol = (name) => {
    if (!collections.has(name)) collections.set(name, []);
    return collections.get(name);
  };

  const checkUnique = (colName, doc, excludeIdx = -1) => {
    const indexes = uniqueIndexes.get(colName) || [];
    const docs = getCol(colName);
    for (const idx of indexes) {
      const keys = Object.keys(idx.key);
      const val = getPath(doc, keys[0]);
      if (idx.sparse && (val === undefined || val === null)) continue;
      for (let i = 0; i < docs.length; i += 1) {
        if (i === excludeIdx) continue;
        const match = keys.every((k) => valuesEqual(getPath(docs[i], k), getPath(doc, k)));
        if (match) {
          return `E11000 duplicate key error collection: ${colName} index: ${idx.name}`;
        }
      }
    }
    return null;
  };

  function handleCommand(cmd) {
    if (cmd.hello !== undefined || cmd.isMaster !== undefined || cmd.ismaster !== undefined) {
      return {
        ismaster: true,
        isWritablePrimary: true,
        maxBsonObjectSize: 16777216,
        maxMessageSizeBytes: 48000000,
        maxWriteBatchSize: 100000,
        localTime: new Date(),
        minWireVersion: 0,
        maxWireVersion: 21,
        readOnly: false,
        ok: 1,
      };
    }

    if (cmd.ping !== undefined || cmd.endSessions !== undefined) {
      return { ok: 1 };
    }

    if (cmd.buildInfo !== undefined || cmd.buildinfo !== undefined) {
      return { version: '7.0.0-embedded', versionArray: [7, 0, 0, 0], ok: 1 };
    }

    if (cmd.dropDatabase !== undefined) {
      collections.clear();
      uniqueIndexes.clear();
      return { dropped: cmd.$db || 'test', ok: 1 };
    }

    if (cmd.createIndexes !== undefined) {
      const colName = cmd.createIndexes;
      const existing = uniqueIndexes.get(colName) || [];
      for (const idx of cmd.indexes || []) {
        if (idx.unique) {
          existing.push({ key: idx.key, name: idx.name || Object.keys(idx.key).join('_'), sparse: Boolean(idx.sparse) });
        }
      }
      uniqueIndexes.set(colName, existing);
      return { createdCollectionAutomatically: true, numIndexesBefore: 1, numIndexesAfter: 1 + existing.length, ok: 1 };
    }

    if (cmd.insert !== undefined) {
      const colName = cmd.insert;
      const docs = getCol(colName);
      const toInsert = cmd.documents || [];
      let n = 0;
      const writeErrors = [];
      for (let i = 0; i < toInsert.length; i += 1) {
        const d = structuredCloneSafe(toInsert[i]);
        if (!d._id) d._id = new BSON.ObjectId();
        const err = checkUnique(colName, d);
        if (err) {
          writeErrors.push({ index: i, code: 11000, errmsg: err });
        } else {
          docs.push(d);
          n += 1;
        }
      }
      return writeErrors.length > 0 ? { n, writeErrors, ok: 1 } : { n, ok: 1 };
    }

    if (cmd.find !== undefined) {
      const colName = cmd.find;
      const docs = getCol(colName);
      let matched = docs.filter((d) => matchesFilter(d, cmd.filter));
      if (cmd.sort) matched = sortDocs(matched, cmd.sort);
      if (cmd.skip) matched = matched.slice(Number(cmd.skip));
      if (cmd.limit && Number(cmd.limit) > 0) matched = matched.slice(0, Number(cmd.limit));
      const projected = matched.map((d) => applyProjection(d, cmd.projection));
      return {
        cursor: {
          id: 0n,
          ns: `${cmd.$db || 'findit'}.${colName}`,
          firstBatch: projected,
        },
        ok: 1,
      };
    }

    if (cmd.update !== undefined) {
      const colName = cmd.update;
      const docs = getCol(colName);
      let n = 0;
      let nModified = 0;
      const upserted = [];
      const updates = cmd.updates || [];
      for (let idx = 0; idx < updates.length; idx += 1) {
        const u = updates[idx];
        let matchedAny = false;
        for (let i = 0; i < docs.length; i += 1) {
          if (matchesFilter(docs[i], u.q)) {
            matchedAny = true;
            n += 1;
            docs[i] = applyUpdate(docs[i], u.u, false);
            nModified += 1;
            if (!u.multi) break;
          }
        }
        if (!matchedAny && u.upsert) {
          const base = { _id: new BSON.ObjectId(), ...(u.q || {}) };
          const inserted = applyUpdate(base, u.u, true);
          docs.push(inserted);
          n += 1;
          upserted.push({ index: idx, _id: inserted._id });
        }
      }
      return { n, nModified, ...(upserted.length > 0 ? { upserted } : {}), ok: 1 };
    }

    if (cmd.findAndModify !== undefined) {
      const colName = cmd.findAndModify;
      const docs = getCol(colName);
      let matchIdx = docs.findIndex((d) => matchesFilter(d, cmd.query || {}));
      if (matchIdx === -1) {
        if (cmd.upsert) {
          const base = { _id: new BSON.ObjectId(), ...(cmd.query || {}) };
          const inserted = applyUpdate(base, cmd.update || {}, true);
          docs.push(inserted);
          return {
            lastErrorObject: { n: 1, updatedExisting: false, upserted: inserted._id },
            value: cmd.new ? structuredCloneSafe(inserted) : null,
            ok: 1,
          };
        }
        return { lastErrorObject: { n: 0, updatedExisting: false }, value: null, ok: 1 };
      }

      if (cmd.remove) {
        const removed = docs.splice(matchIdx, 1)[0];
        return { lastErrorObject: { n: 1 }, value: structuredCloneSafe(removed), ok: 1 };
      }

      const before = structuredCloneSafe(docs[matchIdx]);
      const after = applyUpdate(docs[matchIdx], cmd.update || {}, false);
      docs[matchIdx] = after;
      return {
        lastErrorObject: { n: 1, updatedExisting: true },
        value: cmd.new ? structuredCloneSafe(after) : before,
        ok: 1,
      };
    }

    if (cmd.delete !== undefined) {
      const colName = cmd.delete;
      const docs = getCol(colName);
      let n = 0;
      for (const del of cmd.deletes || []) {
        const limit = del.limit === 1 ? 1 : Infinity;
        let removedForSpec = 0;
        for (let i = docs.length - 1; i >= 0 && removedForSpec < limit; i -= 1) {
          if (matchesFilter(docs[i], del.q || {})) {
            docs.splice(i, 1);
            removedForSpec += 1;
            n += 1;
          }
        }
      }
      return { n, ok: 1 };
    }

    if (cmd.count !== undefined) {
      const docs = getCol(cmd.count);
      const count = docs.filter((d) => matchesFilter(d, cmd.query || {})).length;
      return { n: count, ok: 1 };
    }

    if (cmd.distinct !== undefined) {
      const docs = getCol(cmd.distinct).filter((d) => matchesFilter(d, cmd.query || {}));
      const seen = [];
      for (const d of docs) {
        const v = getPath(d, cmd.key);
        if (v !== undefined && !seen.some((s) => valuesEqual(s, v))) {
          seen.push(structuredCloneSafe(v));
        }
      }
      return { values: seen, ok: 1 };
    }

    if (cmd.aggregate !== undefined) {
      let pipelineDocs = getCol(cmd.aggregate).map(structuredCloneSafe);
      for (const stage of cmd.pipeline || []) {
        if (stage.$match) {
          pipelineDocs = pipelineDocs.filter((d) => matchesFilter(d, stage.$match));
        } else if (stage.$group) {
          const groupSpec = stage.$group;
          const groups = new Map();
          for (const d of pipelineDocs) {
            let groupKey;
            if (groupSpec._id && typeof groupSpec._id === 'object' && groupSpec._id.$dateToString) {
              const dtVal = getPath(d, String(groupSpec._id.$dateToString.date).replace(/^\$/, ''));
              const dt = dtVal ? new Date(dtVal) : new Date();
              groupKey = dt.toISOString().slice(0, 7);
            } else if (typeof groupSpec._id === 'string' && groupSpec._id.startsWith('$')) {
              groupKey = getPath(d, groupSpec._id.slice(1));
            } else {
              groupKey = groupSpec._id ?? null;
            }
            const mapKey = String(groupKey);
            if (!groups.has(mapKey)) {
              const init = { _id: groupKey };
              for (const k of Object.keys(groupSpec)) {
                if (k !== '_id') init[k] = 0;
              }
              groups.set(mapKey, init);
            }
            const acc = groups.get(mapKey);
            for (const [k, expr] of Object.entries(groupSpec)) {
              if (k !== '_id' && expr && typeof expr === 'object' && '$sum' in expr) {
                acc[k] += Number(expr.$sum) || 1;
              }
            }
          }
          pipelineDocs = Array.from(groups.values());
        } else if (stage.$sort) {
          pipelineDocs = sortDocs(pipelineDocs, stage.$sort);
        } else if (stage.$limit) {
          pipelineDocs = pipelineDocs.slice(0, Number(stage.$limit));
        }
      }
      return {
        cursor: {
          id: 0n,
          ns: `${cmd.$db || 'findit'}.${cmd.aggregate}`,
          firstBatch: pipelineDocs,
        },
        ok: 1,
      };
    }

    return { ok: 1 };
  }

  const server = net.createServer((socket) => {
    let buffer = Buffer.alloc(0);

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 16) {
        const msgLen = buffer.readInt32LE(0);
        if (buffer.length < msgLen) break;

        const packet = buffer.subarray(0, msgLen);
        buffer = buffer.subarray(msgLen);

        const requestId = packet.readInt32LE(4);
        const opCode = packet.readInt32LE(12);

        if (opCode === OP_QUERY) {
          let offset = 20;
          while (packet[offset] !== 0 && offset < packet.length) offset += 1;
          offset += 1 + 8; // skip null terminator + numberToSkip + numberToReturn
          const queryDoc = BSON.deserialize(packet.subarray(offset), { promoteValues: true });
          const reply = handleCommand(queryDoc);
          socket.write(buildOpQueryReply(requestId, reply));
        } else if (opCode === OP_MSG) {
          let offset = 20; // skip header (16) + flagBits (4)
          let bodyDoc = {};
          const sequences = {};
          while (offset < packet.length) {
            const kind = packet.readUInt8(offset);
            offset += 1;
            if (kind === 0) {
              const docLen = packet.readInt32LE(offset);
              bodyDoc = BSON.deserialize(packet.subarray(offset, offset + docLen), { promoteValues: true });
              offset += docLen;
            } else if (kind === 1) {
              const secLen = packet.readInt32LE(offset);
              const secEnd = offset + secLen;
              let pos = offset + 4;
              let identifier = '';
              while (packet[pos] !== 0 && pos < secEnd) pos += 1;
              identifier = packet.subarray(offset + 4, pos).toString('utf8');
              pos += 1;
              const docs = [];
              while (pos < secEnd) {
                const dLen = packet.readInt32LE(pos);
                docs.push(BSON.deserialize(packet.subarray(pos, pos + dLen), { promoteValues: true }));
                pos += dLen;
              }
              sequences[identifier] = docs;
              offset = secEnd;
            } else {
              break;
            }
          }
          const fullCmd = { ...bodyDoc, ...sequences };
          const reply = handleCommand(fullCmd);
          socket.write(buildOpMsgReply(requestId, reply));
        }
      }
    });

    socket.on('error', () => {});
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    uri: `mongodb://127.0.0.1:${port}/findit_ai_dev_${crypto.randomBytes(3).toString('hex')}`,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}
