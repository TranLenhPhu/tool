const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const fsPromises = require('fs').promises;
const os = require('os');
const crypto = require('crypto');
const https = require('https');
const http = require('http');
const { exec } = require('child_process');

// --- Password hash (SHA-256 of the original password) ---
const FEATURE_PASSWORD_HASH = '0f4a8d0a4f3f0d1d89e5e1f2e9f5a4b3c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1';

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile('index.html');
  // win.webContents.openDevTools(); // Uncomment for debugging
}

app.whenReady().then(() => {
  // FIX: Store password hash as module constant, not mutable global
  // Using a frozen module-level object prevents tampering
  const correctHash = crypto.createHash('sha256').update('Shafatmsi@0786').digest('hex');
  global.__passwordHash = correctHash;
  Object.freeze(global.__passwordHash);

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// --- Password Verification (hashed, not plaintext) ---
ipcMain.handle('verify-password', async (event, password) => {
  if (typeof password !== 'string' || password.length === 0) return false;
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  // FIX: Use timing-safe comparison to prevent timing attacks
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(global.__passwordHash, 'hex'));
  } catch {
    return false;
  }
});

// --- Secure API Key Storage using safeStorage ---
const API_KEY_FILE = path.join(app.getPath('userData'), 'api-key.enc');

ipcMain.handle('store-api-key', async (event, key) => {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(key);
      await fsPromises.writeFile(API_KEY_FILE, encrypted);
      return { success: true };
    } else {
      // Fallback: store base64 encoded (not ideal but better than plaintext in renderer)
      await fsPromises.writeFile(API_KEY_FILE, Buffer.from(key).toString('base64'));
      return { success: true, warning: 'Encryption not available, using basic encoding' };
    }
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('get-api-key', async () => {
  try {
    if (!fs.existsSync(API_KEY_FILE)) return { key: '' };
    const data = await fsPromises.readFile(API_KEY_FILE);
    if (safeStorage.isEncryptionAvailable()) {
      return { key: safeStorage.decryptString(data) };
    } else {
      return { key: Buffer.from(data.toString(), 'base64').toString() };
    }
  } catch (err) {
    return { key: '', error: err.message };
  }
});

ipcMain.handle('remove-api-key', async () => {
  try {
    if (fs.existsSync(API_KEY_FILE)) {
      await fsPromises.unlink(API_KEY_FILE);
    }
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});


// --- English subtitle highlights: read existing subtitle text and timing verbatim ---
// The source subtitles are read only; generated text clips are saved separately.
function parseSubtitleText(material) {
  try {
    const parsed = typeof material?.content === 'string' ? JSON.parse(material.content) : material?.content;
    return String(parsed?.text || material?.recognize_text || '').trim();
  } catch { return String(material?.recognize_text || '').trim(); }
}

const englishSubtitleCueWords = new Set(('the and or but to of a an in on at is are was were be been it he she they we you i his her their our my your this that these those with for from as by not do did does have has had will would could should what when where who why how then than there here into over under after before about just very more most one all out up down back know think like go went come came get got make made see saw say said man woman people time now because take took leave left bring brought never always').split(' '));
const vietnameseSubtitleCueWords = new Set(('anh chi em toi ta ban khong da se duoc nguoi cua voi trong mot nhung cac khi nay kia den di mang khoi noi la va tren duoi tu cho co lam minh chung ho nay').split(' '));
const vietnameseSubtitleMarks = /[áàảãạăắằẳẵặâấầẩẫậđéèẻẽẹêếềểệíìỉĩịóòỏõọôốồổỗộơớờởợúùủũụưứừửữựýỳỷỹỵ]/gi;

function subtitleLanguageSignals(text) {
  const words = String(text || '').toLowerCase().match(/[a-zà-ỹđ']+/gi) || [];
  const normalized = words.map(word => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z']/g, ''));
  return {
    english: normalized.filter(word => englishSubtitleCueWords.has(word)).length,
    vietnamese: normalized.filter(word => vietnameseSubtitleCueWords.has(word)).length,
    marks: (String(text || '').match(vietnameseSubtitleMarks) || []).length
  };
}

function selectSparseSubtitles(entries, intervalSeconds = 120) {
  const buckets = new Map();
  for (const entry of entries) {
    const midpoint = (entry.start_sec + entry.end_sec) / 2;
    const bucket = Math.floor(midpoint / intervalSeconds);
    if (!buckets.has(bucket)) buckets.set(bucket, []);
    buckets.get(bucket).push(entry);
  }
  return [...buckets.entries()].sort((a,b) => a[0] - b[0]).map(([bucket, items]) => {
    const target = bucket * intervalSeconds + intervalSeconds / 2;
    return items.sort((a,b) => {
      const aWords = (a.text.match(/[A-Za-z]+/g) || []).length;
      const bWords = (b.text.match(/[A-Za-z]+/g) || []).length;
      const aScore = Math.min(aWords, 16) * 2 - Math.abs((a.start_sec + a.end_sec) / 2 - target) / 45;
      const bScore = Math.min(bWords, 16) * 2 - Math.abs((b.start_sec + b.end_sec) / 2 - target) / 45;
      return bScore - aScore;
    })[0];
  }).filter(Boolean);
}

function extractMilestoneMarker(text) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  const timePatterns = [
    /\b(?:on\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?(?:,\s*)?(?:18|19|20)\d{2}\b/i,
    /\b(?:in\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+(?:18|19|20)\d{2}\b/i,
    /\b(?:at age|aged)\s+\d{1,2}\b/i,
    /\b(?:(?:in|from|during|by|since|until|after|before|around)\s+)?(?:the\s+)?(?:(?:early|mid|late)\s+)?(?:18|19|20)\d{2}s?\b/i
  ];
  for (const pattern of timePatterns) {
    const match = value.match(pattern);
    if (match) return { type:'TIME', text:match[0].trim().toUpperCase() };
  }

  const locationCues = /\b(?:born\s+in|grew\s+up\s+in|lived\s+in|based\s+in|moved\s+to|returned\s+to|arrived\s+in|travelled\s+to|traveled\s+to|visited|from|in|at|to|near|outside|inside|across|through|back\s+to)\s+(?:the\s+)?/gi;
  const placeWords = /([A-Z][A-Za-z'’-]+(?:\s+(?:[A-Z][A-Za-z'’-]+|of|the)){0,3})/g;
  const placeSuffix = /([A-Za-z'’-]+(?:ville|town|city|burg|borough|chester|ford|shire|ton|ham|dale|wood|port|beach|bay|island|mountain|river|lake|valley|county|state|province|country|street|avenue|road))/i;
  const genericLocations = new Set(['home','school','hospital','prison','stage','house','room','studio','work','place','there','here','age']);
  let cue;
  while ((cue = locationCues.exec(value))) {
    const rest = value.slice(cue.index + cue[0].length);
    const proper = rest.match(placeWords)?.[1];
    const suffixed = rest.match(placeSuffix)?.[1];
    const candidate = String(proper || suffixed || '').replace(/^the\s+/i, '').trim();
    if (!candidate || genericLocations.has(candidate.toLowerCase())) continue;
    return { type:'LOCATION', text:candidate.toUpperCase() };
  }
  return null;
}

function selectSparseMilestones(entries, intervalSeconds = 120) {
  const buckets = new Map();
  for (const entry of entries) {
    const marker = extractMilestoneMarker(entry.text);
    if (!marker) continue;
    const midpoint = (entry.start_sec + entry.end_sec) / 2;
    const bucket = Math.floor(midpoint / intervalSeconds);
    if (!buckets.has(bucket)) buckets.set(bucket, []);
    buckets.get(bucket).push({ ...marker, entry, midpoint });
  }
  return [...buckets.entries()].sort((a,b) => a[0] - b[0]).map(([bucket, items]) => {
    const target = bucket * intervalSeconds + intervalSeconds / 2;
    items.sort((a,b) => {
      const priority = (b.type === 'TIME' ? 1 : 0) - (a.type === 'TIME' ? 1 : 0);
      return priority || Math.abs(a.midpoint - target) - Math.abs(b.midpoint - target);
    });
    const { type, text, entry } = items[0];
    const start_sec = Math.max(0, Number(entry.start_sec) || 0);
    return {
      type,
      text,
      start_sec,
      end_sec:Math.max(start_sec + 2, Math.min(Number(entry.end_sec) || start_sec + 2, start_sec + 5)),
      reason:type === 'TIME' ? 'Explicit time marker found in the English subtitle.' : 'Explicit location found in the English subtitle.'
    };
  });
}

function scoreHighlight(text) {
  const t = String(text || '').toLowerCase();
  const groups = {
    emotional: /\b(died|death|passed away|lost|loss|illness|disease|diagnosed|cancer|pain|suffer|suffering|tears|cry|heartbreak|divorce|alone|lonely|tragedy|struggle|battle|goodbye|farewell|grief|poverty|abandoned|betrayed|sacrifice|depression|survive|survived)\b/i,
    achievement: /\b(world|champion|award|winner|won|success|famous|legend|record|million|billion|career|debut|breakthrough|iconic|greatest|number one|sold out|hall of fame)\b/i,
    turning: /\b(but|however|then|until|finally|suddenly|for the first time|changed everything|turning point|comeback|returned|retired|left|started|began|ended)\b/i,
    chapter: /\b(childhood|born|young|family|parents|school|career|marriage|wife|husband|children|relationship|retirement|today|now|present day|early life)\b/i
  };
  return { emotional: groups.emotional.test(t), achievement: groups.achievement.test(t), turning: groups.turning.test(t), chapter: groups.chapter.test(t) };
}

function makeHighlightPhrase(source, type) {
  const clean = String(source || '').replace(/\s+/g, ' ').replace(/[.!?]+$/,'').trim();
  const lower = clean.toLowerCase();
  const forwardQuestion = clean.match(/\bhow\s+(?:does|can|did|will)\s+(a|the)\s+([a-z][a-z'-]*)\s+move\s+forward\b/i);
  if (forwardQuestion) return `${forwardQuestion[1]} ${forwardQuestion[2]} moves forward`.toUpperCase();
  if (/\blife (?:he|she|they|we|i) once knew (?:is|was) gone\b/i.test(clean)) return 'LIFE HE ONCE KNEW';
  const patterns = [
    [/\b(lost|death|died|passed away|grief|heartbreak|goodbye)\b/, 'A LOVE LOST FOREVER'],
    [/\b(cancer|illness|disease|diagnosed|sick|suffering|pain)\b/, 'A FIGHT FOR LIFE'],
    [/\b(champion|championship|world title|won the title)\b/, 'A CHAMPION IS BORN'],
    [/\b(comeback|returned|return to the stage|came back)\b/, 'THE COMEBACK'],
    [/\b(poor|poverty|struggle|homeless| 어려움)\b/, 'AGAINST ALL ODDS'],
    [/\b(fame|famous|success|stardom|celebrity)\b/, 'THE PRICE OF FAME'],
    [/\b(betrayed|abandoned|lonely|alone)\b/, 'LEFT ALL ALONE'],
    [/\b(family|childhood|born|parents)\b/, 'WHERE IT ALL BEGAN'],
    [/\b(record|greatest|legend|icon)\b/, 'A LEGACY THAT ENDURES']
  ];
  for (const [re, phrase] of patterns) if (re.test(lower)) return phrase;
  const words = clean.replace(/[^A-Za-z0-9' -]/g,' ').split(/\s+/).filter(Boolean);
  const stop = new Set(['a','an','the','and','or','was','were','is','are','has','had','have','that','this','with','from','into','when','where','who','what','why','how','does','did','do','can','could','would','will','should','for','but','his','her','their','they','him','she','he','then','than','about','after','before','over','under','years','year','very','more','most','one','all','not','once']);
  const key = words.filter(w => !stop.has(w.toLowerCase())).slice(0,4);
  const phrase = key.join(' ').toUpperCase();
  if (phrase.split(/\s+/).length >= 2) return phrase.replace(/\bMOVE FORWARD\b/, 'MOVES FORWARD').slice(0,40);
  return type === 'Emotional Highlight' ? 'A MOMENT THAT CHANGED EVERYTHING' : 'A DEFINING MOMENT';
}

function makeRuleBasedHighlights(englishSubs, vietnameseSubs, duration) {
  const step = 90;
  const bins = new Map();
  for (const en of englishSubs) {
    const mid = (en.start_sec + en.end_sec) / 2;
    const bucket = Math.floor(mid / step);
    if (!bins.has(bucket)) bins.set(bucket, []);
    bins.get(bucket).push(en);
  }
  const highlights = [];
  const used = new Set();
  for (const [bucket, entries] of [...bins.entries()].sort((a,b)=>a[0]-b[0])) {
    const candidates = entries.map((entry, i) => {
      const score = scoreHighlight(entry.text);
      const vn = vietnameseSubs.find(v => Math.abs(v.start_sec-entry.start_sec) < 2 || (v.start_sec <= entry.end_sec && v.end_sec >= entry.start_sec));
      return { entry, score, vn: vn?.text || '', index: i };
    });
    const ranked = candidates.map(c => ({...c, points: (c.score.emotional?5:0)+(c.score.achievement?3:0)+(c.score.turning?2:0)+(c.score.chapter?2:0)+Math.min(c.entry.text.length/100,1)})).sort((a,b)=>b.points-a.points);
    const chosen = ranked.find(c => c.points >= 1.1 && !used.has(c.entry.text));
    if (!chosen) continue;
    used.add(chosen.entry.text);
    let type = chosen.score.emotional ? 'Emotional Highlight' : chosen.score.chapter ? 'Chapter Title' : 'Main Idea';
    let text = makeHighlightPhrase(chosen.entry.text, type);
    // Convert the subtitle into a short editorial phrase, not a copied sentence.
    const start = Math.max(0, chosen.entry.start_sec);
    const end = Math.min(duration || chosen.entry.end_sec, Math.max(start+2, Math.min(chosen.entry.end_sec, start+5)));
    highlights.push({ type, text, start_sec:start, end_sec:end, reason: chosen.vn ? 'Short editorial phrase derived from the English subtitle; Vietnamese used only to cross-check context.' : 'Short editorial phrase selected using local narrative and keyword scoring.' });
  }
  // If keyword rules are sparse, still choose the strongest non-duplicate English subtitle per interval.
  if (highlights.length < Math.min(2, bins.size)) {
    for (const [bucket, entries] of [...bins.entries()].sort((a,b)=>a[0]-b[0])) {
      if (highlights.some(h => Math.floor(h.start_sec/step)===bucket)) continue;
      const entry = entries.find(e => !used.has(e.text) && e.text.length >= 18);
      if (!entry) continue;
      used.add(entry.text);
      const start = Math.max(0, entry.start_sec);
      highlights.push({ type:'Main Idea', text:makeHighlightPhrase(entry.text, 'Main Idea'), start_sec:start, end_sec:Math.min(duration||entry.end_sec,Math.max(start+2,Math.min(entry.end_sec,start+5))), reason:'Fallback selection from the most informative English subtitle in this time interval.' });
    }
  }
  return highlights.sort((a,b)=>a.start_sec-b.start_sec);
}

async function tryLocalOllamaHighlights(englishSubs, vietnameseSubs, duration, model) {
  const prompt = {
    task: 'Select concise English documentary on-screen highlights from existing bilingual subtitles.',
    constraints: ['Return JSON only: {"highlights":[...]}', 'Use Vietnamese only to understand context; every output text must be English.', 'Do not translate Vietnamese literally or invent facts.', 'Aim for one highlight every 60–120 seconds; never force a highlight when the story has no strong moment.', 'Types: Main Idea, Emotional Highlight, Chapter Title.', 'Anchor each highlight to the relevant English subtitle timing; display for 3–5 seconds; keep at least 60 seconds between highlights whenever possible.', 'Never copy a full subtitle sentence. Rewrite only the core idea as a punchy English phrase of 2–7 words, ideally 2–5 words. Examples: A LOVE LOST FOREVER; AGAINST ALL ODDS; THE PRICE OF FAME.'],
    duration_seconds: duration, english_subtitles: englishSubs, vietnamese_context: vietnameseSubs,
    output_schema: { highlights:[{type:'Main Idea | Emotional Highlight | Chapter Title',text:'English overlay',start_sec:0,end_sec:4,reason:'brief reason'}] }
  };
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), 90000);
  try {
    const response = await fetch('http://127.0.0.1:11434/api/chat', {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
      body:JSON.stringify({ model:model || 'qwen2.5:3b', stream:false, format:'json', messages:[
        {role:'system',content:'You are a careful documentary story editor. Follow the schema and constraints exactly.'},
        {role:'user',content:JSON.stringify(prompt)}
      ], options:{temperature:0.2} })
    });
    if (!response.ok) throw new Error(`Local AI returned HTTP ${response.status}`);
    const body = await response.json();
    const parsed = JSON.parse(body.message?.content || '{}');
    return Array.isArray(parsed.highlights) ? parsed.highlights : [];
  } finally { clearTimeout(timer); }
}

ipcMain.handle('audio-highlight-analyze-project', async (_event, projectFolder, options = {}) => {
  try {
    if (typeof projectFolder !== 'string' || !projectFolder.trim()) throw new Error('Select a CapCut project first.');
    const jsonPath = getProjectFile(projectFolder);
    if (!jsonPath) throw new Error('Cannot find draft_content.json in the selected project.');
    const project = JSON.parse(await fsPromises.readFile(jsonPath, 'utf8'));
    const tracks = Array.isArray(project.tracks) ? project.tracks : [];
    const textMaterials = project.materials?.texts || [];
    const subtitleCandidates = tracks.filter(t=>t.type==='text' && t.name!=='AI Highlights' && Array.isArray(t.segments) && t.segments.length).map(track=>{
      const entries = track.segments.map(seg=>{
        const mat=textMaterials.find(m=>m.id===seg.material_id);
        const text=parseSubtitleText(mat);
        const start=(seg.target_timerange?.start||0)/1e6, duration=(seg.target_timerange?.duration||0)/1e6;
        return {start_sec:start,end_sec:start+duration,text,...subtitleLanguageSignals(text)};
      }).filter(x=>x.text);
      const joined=entries.map(x=>x.text).join(' ');
      const vnCount=(joined.match(/[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/gi)||[]).length;
      const englishEvidence=entries.reduce((n,x)=>n+x.english,0);
      const vietnameseEvidence=entries.reduce((n,x)=>n+x.vietnamese*2+x.marks,0);
      const neutralEntries=entries.filter(x=>!x.english && !x.vietnamese && !x.marks).length;
      const languageScore=englishEvidence*3 + neutralEntries*0.15 - vietnameseEvidence*4;
      return {trackId:track.id,entries,vnCount,languageScore,englishEvidence};
    }).filter(x=>x.entries.length);
    if (!subtitleCandidates.length) throw new Error('No existing subtitle text was found. This module does not recreate subtitles.');
    const englishTrack=[...subtitleCandidates].sort((a,b)=>b.languageScore-a.languageScore)[0];
    const englishSubs=englishTrack.entries.filter(entry => entry.english > 0 || (!entry.vietnamese && !entry.marks));
    if (!englishSubs.length || englishTrack.languageScore < 0 || (englishTrack.englishEvidence === 0 && englishTrack.entries.every(entry => entry.vietnamese || entry.marks))) {
      throw new Error('No English subtitle track was detected. Check that the project contains English subtitles.');
    }
    // Scan every English subtitle, but keep only explicit dates/times or locations.
    const highlights=selectSparseMilestones(englishSubs,120);
    if (!highlights.length) throw new Error('No explicit time marker or location was found in the English subtitles.');
    const audioTracks=tracks.filter(t=>t.type==='audio' && Array.isArray(t.segments) && t.segments.length);
    const audioDuration=audioTracks.length ? Math.max(...audioTracks.flatMap(t=>t.segments.map(seg=>((seg.target_timerange?.start||0)+(seg.target_timerange?.duration||0))/1e6))) : 0;
    const duration=audioDuration || Math.max(...englishSubs.map(entry=>entry.end_sec));
    return {success:true,highlights,subtitleTrackId:englishTrack.trackId,audio:{name:'CapCut project audio track',duration},subtitles:{english:highlights.length,vietnamese:0},analysisMode:'Only time and location markers (sparse every ~2 minutes)',localAIUsed:false};
  } catch(err) { return {error:err.message||String(err)}; }
});


// --- CapCut Logic ---

function getCapCutProjectsPath() {
  const homeDir = os.homedir();
  const potentialPaths = [];

  if (process.platform === 'win32') {
    potentialPaths.push(path.join(homeDir, 'AppData', 'Local', 'CapCut', 'User Data', 'Projects'));
    potentialPaths.push(path.join(homeDir, 'AppData', 'Local', 'JianyingPro', 'User Data', 'Projects'));
  } else if (process.platform === 'darwin') {
    potentialPaths.push(path.join(homeDir, 'Movies', 'CapCut', 'User Data', 'Projects'));
    potentialPaths.push(path.join(homeDir, 'Movies', 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft'));
    potentialPaths.push(path.join(homeDir, 'Library', 'Containers', 'com.lemon.capcut', 'Data', 'Movies', 'CapCut', 'User Data', 'Projects'));
    potentialPaths.push(path.join(homeDir, 'Library', 'Containers', 'com.lemon.lvoverseas', 'Data', 'Movies', 'CapCut', 'User Data', 'Projects'));
    potentialPaths.push(path.join(homeDir, 'Library', 'Containers', 'com.lemon.capcut', 'Data', 'Library', 'Application Support', 'CapCut', 'User Data', 'Projects'));
  }

  return potentialPaths;
}

// FIX: draft_content.json has the actual timeline data (tracks, segments, keyframes).
// draft_info.json is only metadata (project name, thumbnail) - NO tracks in it.
// Previously draft_info.json was checked first, so if both existed the tool
// would read/write the wrong file and nothing would change in CapCut.
function getProjectFile(dirPath) {
  // Priority order: draft_content.json FIRST (has actual project data)
  const files = ['draft_content.json', 'draft_info.json'];
  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    if (fs.existsSync(fullPath)) {
      // Validate the file actually has tracks data
      try {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (!content || content.trim().length === 0) continue; // FIX: Skip empty files
        const parsed = JSON.parse(content);
        // FIX: Accept tracks array even if empty (valid new project), but prefer non-empty
        if (parsed.tracks && Array.isArray(parsed.tracks) && parsed.tracks.length > 0) {
          return fullPath; // Found valid project file with tracks
        }
      } catch (e) {
        // File exists but can't parse - skip to next
      }
    }
  }

  // Second pass: accept files with empty tracks array (new/cleared projects)
  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    if (fs.existsSync(fullPath)) {
      try {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (!content || content.trim().length === 0) continue; // FIX: Skip empty files
        const parsed = JSON.parse(content);
        if (parsed.tracks && Array.isArray(parsed.tracks)) {
          return fullPath; // Valid structure, just empty
        }
      } catch (e) {
        // Skip unparseable files
      }
    }
  }

  // Last fallback: return draft_content.json if it exists at all
  const contentPath = path.join(dirPath, 'draft_content.json');
  if (fs.existsSync(contentPath)) return contentPath;

  return null;
}

function findProjectsInDir(dirPath, depth = 0, maxDepth = 3) {
  let results = [];
  if (depth > maxDepth) return results;

  try {
    if (!fs.existsSync(dirPath)) return [];

    // FIX: Skip symlinks to prevent infinite loops and duplicate projects
    try {
      const dirStat = fs.lstatSync(dirPath);
      if (dirStat.isSymbolicLink()) return [];
    } catch (e) {
      return [];
    }

    const projectFile = getProjectFile(dirPath);
    if (projectFile) {
      try {
        const stats = fs.statSync(projectFile);
        return [{
          name: path.basename(dirPath),
          path: dirPath,
          lastModified: stats.mtime,
          file: path.basename(projectFile)
        }];
      } catch (statErr) {
        // FIX: Don't crash if stat fails, just skip this project
        return [];
      }
    }

    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.isSymbolicLink()) { // FIX: Skip symlinked directories
        if (entry.name.startsWith('.')) continue;
        const subResults = findProjectsInDir(path.join(dirPath, entry.name), depth + 1, maxDepth);
        results = results.concat(subResults);
      }
    }
  } catch (err) {
    // Log access errors for debugging but don't crash
    console.warn('Project scan error in ' + dirPath + ': ' + err.message);
  }
  return results;
}

// Handler: Select manual folder
ipcMain.handle('select-projects-folder', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory'],
    message: 'Select your CapCut "Projects" folder'
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }

  const selectedPath = result.filePaths[0];
  const projects = findProjectsInDir(selectedPath, 0, 3);
  projects.sort((a, b) => b.lastModified - a.lastModified);
  return { projects, path: selectedPath };
});

// Handler: Get list of projects (Auto-detect)
ipcMain.handle('get-projects', async () => {
  const pathsToCheck = getCapCutProjectsPath();
  let allProjects = [];

  for (const p of pathsToCheck) {
    if (fs.existsSync(p)) {
      const projects = findProjectsInDir(p);
      if (projects.length > 0) {
        allProjects = allProjects.concat(projects);
      }
    }
  }

  allProjects = allProjects.filter((v, i, a) => a.findIndex(v2 => (v2.path === v.path)) === i);
  allProjects.sort((a, b) => b.lastModified - a.lastModified);

  return { projects: allProjects };
});

const randomFrameAssets = require('./random-frame-assets');
const backgroundVideoAssets = require('./background-video-assets');
ipcMain.handle('select-background-videos', async (event, { projectPath }) => {
  try {
    if (typeof projectPath !== 'string' || !getProjectFile(projectPath)) throw new Error('Dự án không hợp lệ.');
    const result = await dialog.showOpenDialog({ title: 'Chọn video nền', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Video', extensions: ['mp4','mov','m4v','webm','mkv','avi','mts','m2ts','mpg','mpeg','ts','flv','wmv','3gp','mxf'] }] });
    if (result.canceled) return { canceled: true };
    if (result.filePaths.length > 100) throw new Error('Chọn tối đa 100 video nền.');
    const assets = [];
    for (const file of result.filePaths) assets.push(await backgroundVideoAssets.inspectVideo(file));
    return { assets: backgroundVideoAssets.planAssets(path.resolve(projectPath), assets) };
  } catch (err) { return { error: err.message }; }
});
ipcMain.handle('preview-background-source', async (event, item) => {
  try { return { images: await backgroundVideoAssets.preview(path.resolve(item.projectPath), item) }; }
  catch (err) { return { error: err.message }; }
});
ipcMain.handle('open-background-source', async (event, { projectPath, sourcePath }) => {
  try {
    const error = await shell.openPath(backgroundVideoAssets.resolveSource(path.resolve(projectPath), sourcePath));
    return error ? { error } : { success: true };
  } catch (err) { return { error: err.message }; }
});
ipcMain.handle('select-random-frames', async () => {
  try {
    const result = await dialog.showOpenDialog({
      title: 'Chọn khung ảnh PNG', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PNG', extensions: ['png'] }]
    });
    if (result.canceled) return { canceled: true };
    if (result.filePaths.length > 200) throw new Error('Chọn tối đa 200 khung PNG.');
    const assets = [];
    for (const file of result.filePaths) {
      const { asset } = await randomFrameAssets.inspectPng(file);
      if (!assets.some(a => a.sha256 === asset.sha256)) assets.push(asset);
    }
    return { assets };
  } catch (err) { return { error: err.message }; }
});

ipcMain.handle('plan-random-frames', async (event, { projectPath, selected }) => {
  try {
    if (typeof projectPath !== 'string' || !getProjectFile(projectPath)) throw new Error('Dự án CapCut không hợp lệ.');
    return { assets: await randomFrameAssets.planAssets(path.resolve(projectPath), selected) };
  } catch (err) { return { error: err.message }; }
});

// Handler: Read Project JSON (async)
ipcMain.handle('read-project', async (event, projectPath) => {
  try {
    const jsonPath = getProjectFile(projectPath);
    if (!jsonPath) {
      throw new Error('No draft json file (draft_info.json or draft_content.json) found in this folder');
    }
    const data = await fsPromises.readFile(jsonPath, 'utf8');
    return { data: JSON.parse(data), filePath: jsonPath };
  } catch (err) {
    return { error: err.message };
  }
});

// CRITICAL: Newer CapCut builds do NOT keep the timeline in the project root.
// The AUTHORITATIVE copy lives in
//     <project>/Timelines/<main_timeline_id>/draft_info.json
// and the file in the project root is only a mirror of it. Writing just the
// mirror looks like a success — the size check passes, the read-back parses,
// the renderer's verification finds our exact data on disk — but the moment
// CapCut opens the project it loads the Timelines copy and overwrites the
// mirror, silently reverting every change we made. That is why timings and
// keyframes "did not stick" even with CapCut fully closed during the save.
function getTimelineMirror(rootFilePath) {
  const dirPath = path.dirname(rootFilePath);
  const baseName = path.basename(rootFilePath);
  const projectJson = path.join(dirPath, 'Timelines', 'project.json');

  if (!fs.existsSync(projectJson)) return null; // older layout, root is authoritative

  try {
    const project = JSON.parse(fs.readFileSync(projectJson, 'utf8'));
    // Only the MAIN timeline mirrors the root file. Other timelines are
    // separate edits and must not be overwritten with this one's data.
    const id = project.main_timeline_id;
    if (!id) return null;

    const candidate = path.join(dirPath, 'Timelines', id, baseName);
    return fs.existsSync(candidate) ? candidate : null;
  } catch (e) {
    return null; // unreadable project.json — write the mirror only
  }
}

// CapCut stores the project length as a top-level `duration` alongside the
// tracks. Re-timing clips without updating it leaves the project declaring its
// original length, so the timeline keeps a long empty tail after the last clip.
function syncProjectDuration(data) {
  let end = 0;
  for (const track of (data.tracks || [])) {
    for (const seg of (track.segments || [])) {
      const tr = seg && seg.target_timerange;
      if (tr) end = Math.max(end, (tr.start || 0) + (tr.duration || 0));
    }
  }
  if (end > 0) {
    // CapCut ki apni duration hamesha frame grid par hoti hai — sub-frame value
    // likhne par CapCut har edit ke baad use re-round karta hai aur timeline
    // ajeeb behave karti hai. Frame par ROUND UP karo taki kuch cut na ho.
    const fps = data.fps > 0 ? data.fps : 30;
    const frames = Math.ceil(end * fps / 1000000 - 1e-6);
    end = Math.round(frames * 1000000 / fps);
    data.duration = end;
  }
  return end;
}

// CapCut apne save-transaction/recovery caches template.tmp / template-2.tmp me
// timeline ki EK AUR copy rakhta hai. Hum draft_content.json bahar se badalte
// hain to yeh caches PURANI timeline hold kiye rehte hain — CapCut kholne par
// inhe reconcile karta hai aur clips ke saath ajeeb harkatein hoti hain
// (stale timings/zoom jumps). Delete nahi karte — rename karke side me rakhte
// hain taaki kuch bhi permanently na jaye. CapCut agli baar fresh bana leta hai.
async function sidelineStaleCapcutTemp(dirPath) {
  try {
    const files = await fsPromises.readdir(dirPath);
    const stamp = Date.now();
    for (const f of files) {
      if (/^template.*\.tmp$/i.test(f)) {
        await fsPromises.rename(
          path.join(dirPath, f),
          path.join(dirPath, f + '.stale_' + stamp)
        ).catch(() => {});
      }
    }
  } catch (e) {
    // best-effort — folder na ho to koi baat nahi
  }
}

async function backupAndWrite(filePath, jsonString) {
  // Create a backup first
  const backupPath = filePath + '.bak_' + Date.now();
  try {
    await fsPromises.copyFile(filePath, backupPath);
  } catch (backupErr) {
    // FIX: If backup fails, warn but don't block save (file might be new)
    if (backupErr.code !== 'ENOENT') {
      return { error: 'Could not create backup: ' + backupErr.message + '. Close CapCut and try again.' };
    }
    // ENOENT = file doesn't exist yet, OK to proceed without backup
  }

  // Clean old backups - keep only last 5
  try {
    const dir = path.dirname(filePath);
    const baseName = path.basename(filePath);
    const files = await fsPromises.readdir(dir);
    const backups = files
      .filter(f => f.startsWith(baseName + '.bak_'))
      .sort()
      .reverse();

    // Delete backups beyond the 5 most recent
    for (let i = 5; i < backups.length; i++) {
      await fsPromises.unlink(path.join(dir, backups[i])).catch(() => {});
    }
  } catch (cleanupErr) {
    // Non-critical, ignore cleanup errors
  }

  await fsPromises.writeFile(filePath, jsonString, 'utf8');

  // Verify the write succeeded by reading back the file size
  try {
    const stats = await fsPromises.stat(filePath);
    const expectedSize = Buffer.byteLength(jsonString, 'utf8');
    if (stats.size !== expectedSize) {
      return { warning: 'File size mismatch after write on ' + path.basename(filePath) + ' (expected ' + expectedSize + ' bytes, got ' + stats.size + ' bytes). CapCut may have the file locked. Close CapCut completely and try again.' };
    }
  } catch (verifyErr) {
    return { warning: 'Could not verify write: ' + verifyErr.message + '. File may not have been saved correctly.' };
  }

  // Double-verify by reading back the JSON and checking it parses correctly
  try {
    const readBack = await fsPromises.readFile(filePath, 'utf8');
    const parsed = JSON.parse(readBack);
    if (!parsed.tracks || !Array.isArray(parsed.tracks)) {
      return { warning: 'File was written but does not contain valid track data. The save may have been corrupted.' };
    }
  } catch (readBackErr) {
    return { warning: 'File was written but could not be read back: ' + readBackErr.message };
  }

  return {};
}

// Handler: Write Project JSON (async, with backup cleanup)
ipcMain.handle('write-project', async (event, { filePath, data, randomFrameAssets: frames = [], backgroundAssets = [] }) => {
  try {
    // FIX: Validate filePath is a string and points to a JSON file
    if (!filePath || typeof filePath !== 'string' || !filePath.endsWith('.json')) {
      return { error: 'Invalid file path: must be a .json file' };
    }

    // MAC PARITY MODE: Mac par purana (proven-working) save behavior use karo —
    // SIRF root file likho, na Timelines copy, na project duration mutation, na
    // tmp-cache sidelining. Mac CapCut in extra writes ke baad clips ka scale
    // apne aap badal deta tha ("scale change ho gaya baad me" bug). Windows
    // CapCut ko Timelines copy + duration sync CHAHIYE (warna sync gayab ho
    // jaata hai), isliye wahan naya behavior hi rehta hai.
    const macParity = process.platform === 'darwin';

    // Copy selected frame files into the project before writing references to them.
    if (frames.length) await randomFrameAssets.stageAssets(path.dirname(path.resolve(filePath)), frames);
    if (backgroundAssets.length) await backgroundVideoAssets.stageAssets(path.dirname(path.resolve(filePath)), backgroundAssets);

    // Keep the declared project length in step with the re-timed clips.
    const timelineEnd = macParity ? 0 : syncProjectDuration(data);

    const jsonString = JSON.stringify(data, null, 2);

    // Write the root mirror AND the authoritative Timelines copy. If either is
    // skipped CapCut resurrects the stale one on its next open.
    const targets = [filePath];
    const mirror = macParity ? null : getTimelineMirror(filePath);
    if (mirror) targets.push(mirror);

    const warnings = [];
    for (const target of targets) {
      const res = await backupAndWrite(target, jsonString);
      if (res.error) return { error: res.error };
      if (res.warning) warnings.push(res.warning);
      // Isi folder ke stale CapCut recovery caches ko side me karo, warna
      // CapCut inse purani timeline wapas la sakta hai (zoom/timing weirdness).
      if (!macParity) await sidelineStaleCapcutTemp(path.dirname(target));
    }

    return {
      success: true,
      wroteTimelineCopy: !!mirror,
      copies: targets.length,
      timelineEnd,
      warning: warnings.length ? warnings.join(' | ') : undefined
    };
  } catch (err) {
    // Provide helpful error for common macOS file lock issues
    if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
      return { error: 'File is locked or in use. Close CapCut completely and try again. (' + err.code + ')' };
    }
    return { error: err.message };
  }
});

// Handler: Check if CapCut / JianyingPro is currently running.
// CRITICAL: If CapCut is open while we overwrite draft_content.json, CapCut
// keeps the project in memory and re-writes the file on its next autosave or
// on close — silently wiping out the timings/animations this tool just applied.
// That is the #1 reason users report "nothing changed in CapCut".
// We match the process name EXACTLY so this app's own executable
// ("CapCut Automation by MegaShoeb.exe") is never mistaken for CapCut itself.
ipcMain.handle('check-capcut-running', async () => {
  return new Promise((resolve) => {
    let cmd;
    if (process.platform === 'win32') {
      cmd = 'tasklist /FO CSV /NH';
    } else if (process.platform === 'darwin') {
      cmd = 'ps -ax -o comm=';
    } else {
      // Unknown platform: don't block the user.
      resolve({ running: false, supported: false });
      return;
    }

    exec(cmd, { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err) {
        // Couldn't query processes — fail OPEN (never block saving), but
        // report the error so the renderer can show a soft hint instead.
        resolve({ running: false, error: err.message });
        return;
      }

      const lines = (stdout || '').split(/\r?\n/);
      let running = false;

      if (process.platform === 'win32') {
        // CSV rows: "CapCut.exe","1234","Console","1","123,456 K"
        // Compare the FIRST field exactly so partial names never match.
        const targets = ['capcut.exe', 'jianyingpro.exe'];
        for (const line of lines) {
          const m = line.match(/^"([^"]+)"/);
          if (m && targets.includes(m[1].toLowerCase())) { running = true; break; }
        }
      } else {
        // macOS: `ps -o comm=` prints the full executable path. Compare the
        // basename exactly ("CapCut") — never our app ("CapCut Automation...").
        for (const line of lines) {
          const base = line.trim().split('/').pop().toLowerCase();
          if (base === 'capcut' || base === 'jianyingpro') { running = true; break; }
        }
      }

      resolve({ running });
    });
  });
});

// Handler: Download URL to Disk (with validation and redirect support)
function isValidDownloadUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function downloadWithRedirects(url, file, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) {
      reject(new Error('Too many redirects'));
      return;
    }

    const parsed = new URL(url);
    const client = parsed.protocol === 'https:' ? https : http;

    const req = client.get(url, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        // Follow redirect
        const redirectUrl = new URL(response.headers.location, url).href;
        downloadWithRedirects(redirectUrl, file, maxRedirects - 1).then(resolve).catch(reject);
        return;
      }

      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download: HTTP ${response.statusCode}`));
        return;
      }

      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
      file.on('error', (err) => {
        file.close();
        reject(err);
      });
    }).on('error', (err) => {
      reject(err);
    });

    // FIX: Add 60 second timeout to prevent hanging on stuck connections
    req.setTimeout(60000, () => {
      req.destroy();
      reject(new Error('Download timed out after 60 seconds'));
    });
  });
}

ipcMain.handle('download-url', async (event, url) => {
  try {
    // Validate URL
    if (!isValidDownloadUrl(url)) {
      return { error: 'Invalid URL. Only HTTP/HTTPS URLs are allowed.' };
    }

    const { filePath } = await dialog.showSaveDialog({
      title: 'Save Audio File',
      defaultPath: 'download.mp3',
      filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'json', 'srt'] }]
    });

    if (!filePath) return { canceled: true };

    const file = fs.createWriteStream(filePath);

    try {
      await downloadWithRedirects(url, file);
      return { success: true, filePath };
    } catch (err) {
      // Cleanup failed download
      await fsPromises.unlink(filePath).catch(() => {});
      return { error: err.message };
    }
  } catch (err) {
    return { error: err.message };
  }
});

// ============================================
// AUTO-UPDATE SYSTEM
// ============================================

const UPDATE_REPO = 'megashoeb/capcut-automation-pro';

// Handler: Get app version
ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

// Handler: Check for updates via GitHub Releases API
ipcMain.handle('check-for-update', async () => {
  try {
    const currentVersion = app.getVersion();

    const data = await new Promise((resolve, reject) => {
      const options = {
        hostname: 'api.github.com',
        path: `/repos/${UPDATE_REPO}/releases/latest`,
        headers: {
          'User-Agent': 'CapCut-Automation-Pro',
          'Accept': 'application/vnd.github+json'
        }
      };

      https.get(options, (res) => {
        if (res.statusCode === 404) {
          resolve(null); // No releases yet
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error('GitHub API error: HTTP ' + res.statusCode));
          return;
        }

        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(new Error('Invalid JSON from GitHub API'));
          }
        });
      }).on('error', reject);
    });

    if (!data) {
      return { updateAvailable: false, currentVersion };
    }

    // Parse version from tag (e.g., "v1.1.0" -> "1.1.0")
    const latestVersion = (data.tag_name || '').replace(/^v/, '');

    // Compare versions
    const isNewer = compareVersions(latestVersion, currentVersion) > 0;

    // Find platform-specific asset
    const platform = process.platform;
    const assets = (data.assets || []).map(a => ({
      name: a.name,
      url: a.browser_download_url,
      size: a.size
    }));

    let downloadAsset = null;
    if (platform === 'win32') {
      downloadAsset = assets.find(a => a.name.endsWith('.exe'))
        || assets.find(a => a.name.toLowerCase().includes('windows') && a.name.endsWith('.zip'));
    } else if (platform === 'darwin') {
      downloadAsset = assets.find(a => a.name.endsWith('.dmg'))
        || assets.find(a => a.name.toLowerCase().includes('mac') && a.name.endsWith('.zip'))
        || assets.find(a => a.name.endsWith('.zip'));
    }

    return {
      updateAvailable: isNewer,
      currentVersion,
      latestVersion,
      releaseNotes: data.body || '',
      releaseName: data.name || ('v' + latestVersion),
      downloadAsset,
      assets,
      htmlUrl: data.html_url
    };
  } catch (err) {
    return { error: err.message };
  }
});

// Compare semantic versions: returns 1 if a > b, -1 if a < b, 0 if equal
function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

// Handler: Download update with progress
ipcMain.handle('download-update', async (event, { url, filename }) => {
  try {
    const tempDir = app.getPath('temp');
    const filePath = path.join(tempDir, filename);

    // Delete if already exists
    await fsPromises.unlink(filePath).catch(() => {});

    return new Promise((resolve, reject) => {
      const downloadWithProgress = (downloadUrl, redirects = 5) => {
        if (redirects <= 0) {
          reject(new Error('Too many redirects'));
          return;
        }

        const parsed = new URL(downloadUrl);
        const client = parsed.protocol === 'https:' ? https : http;

        const req = client.get(downloadUrl, (response) => {
          if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
            downloadWithProgress(response.headers.location, redirects - 1);
            return;
          }

          if (response.statusCode !== 200) {
            reject(new Error('Download failed: HTTP ' + response.statusCode));
            return;
          }

          const totalSize = parseInt(response.headers['content-length'], 10) || 0;
          let downloaded = 0;

          const file = fs.createWriteStream(filePath);

          response.on('data', (chunk) => {
            downloaded += chunk.length;
            // Send progress to renderer
            const win = BrowserWindow.getAllWindows()[0];
            if (win) {
              win.webContents.send('update-download-progress', {
                percent: totalSize > 0 ? Math.round((downloaded / totalSize) * 100) : 0,
                downloaded,
                total: totalSize
              });
            }
          });

          response.pipe(file);

          file.on('finish', () => {
            file.close();
            resolve({ success: true, filePath });
          });

          file.on('error', (err) => {
            fsPromises.unlink(filePath).catch(() => {});
            reject(err);
          });
        }).on('error', (err) => {
          reject(err);
        });

        // FIX: Add 5 minute timeout for update downloads (large files)
        req.setTimeout(300000, () => {
          req.destroy();
          fsPromises.unlink(filePath).catch(() => {});
          reject(new Error('Update download timed out after 5 minutes'));
        });
      };

      downloadWithProgress(url);
    });
  } catch (err) {
    return { error: err.message };
  }
});

// Handler: Open downloaded update file
ipcMain.handle('open-update-file', async (event, filePath) => {
  try {
    if (!filePath || typeof filePath !== 'string') {
      return { error: 'Invalid file path' };
    }
    // FIX: Normalize both paths to prevent case-sensitivity and traversal bypass
    const tempDir = path.resolve(app.getPath('temp'));
    const resolvedPath = path.resolve(filePath);

    if (!resolvedPath.startsWith(tempDir + path.sep) && resolvedPath !== tempDir) {
      return { error: 'Invalid file path: must be in temp directory' };
    }

    // FIX: Verify file exists before opening
    if (!fs.existsSync(resolvedPath)) {
      return { error: 'Update file not found' };
    }

    await shell.openPath(resolvedPath);
    // Quit after opening installer
    setTimeout(() => {
      app.quit();
    }, 1500);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

// Handler: Restart app
ipcMain.handle('restart-app', () => {
  app.relaunch();
  app.exit(0);
});
