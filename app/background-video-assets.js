const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const run = promisify(execFile);
const extensions = new Set(['.mp4','.mov','.m4v','.webm','.mkv','.avi','.mts','.m2ts','.mpg','.mpeg','.ts','.flv','.wmv','.3gp','.mxf']);
const toolCache = new Map();

async function findTool(name) {
    if (toolCache.has(name)) return toolCache.get(name);
    const exe = name + (process.platform === 'win32' ? '.exe' : '');
    const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
    if (process.resourcesPath) dirs.unshift(path.join(process.resourcesPath, 'bin'));
    if (process.platform !== 'win32') dirs.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin');
    for (const dir of dirs) {
        const candidate = path.join(dir, exe);
        try { await fsp.access(candidate, fs.constants.X_OK); toolCache.set(name, candidate); return candidate; } catch {}
    }
    // WinGet's portable FFmpeg package may not be present in Electron's inherited PATH.
    const base = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    if (base) {
        async function search(dir, depth) {
            if (depth < 0) return null;
            try {
                const candidate = path.join(dir, exe);
                await fsp.access(candidate, fs.constants.X_OK);
                return candidate;
            } catch {}
            if (!depth) return null;
            let entries = [];
            try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return null; }
            for (const entry of entries.filter(e => e.isDirectory())) {
                const found = await search(path.join(dir, entry.name), depth - 1);
                if (found) return found;
            }
            return null;
        }
        let packages = [];
        try { packages = await fsp.readdir(base, { withFileTypes: true }); } catch {}
        for (const pkg of packages.filter(e => e.isDirectory() && /ffmpeg/i.test(e.name))) {
            const found = await search(path.join(base, pkg.name), 4);
            if (found) { toolCache.set(name, found); return found; }
        }
    }
    return null;
}

async function hashFile(file) {
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
    return hash.digest('hex');
}

async function inspectVideo(sourcePath) {
    if (typeof sourcePath !== 'string' || !extensions.has(path.extname(sourcePath).toLowerCase())) throw new Error('Định dạng video không được hỗ trợ.');
    const stat = await fsp.stat(sourcePath);
    if (!stat.isFile()) throw new Error('Nguồn nền không phải tệp video.');
    const probe = await findTool('ffprobe');
    if (!probe) throw new Error('Cần FFprobe (FFmpeg) trong PATH để đọc video nền.');
    const { stdout } = await run(probe, ['-v','error','-show_streams','-show_format','-of','json',sourcePath], { windowsHide: true, timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
    const info = JSON.parse(stdout);
    const stream = (info.streams || []).find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
    const duration = Math.floor((Number(stream?.duration) || Number(info.format?.duration)) * 1000000);
    let width = Number(stream?.width), height = Number(stream?.height);
    const rotation = Number(stream?.side_data_list?.find(s => s.rotation !== undefined)?.rotation || stream?.tags?.rotate || 0);
    if (Math.abs(rotation) % 180 === 90) [width, height] = [height, width];
    if (!(width > 0 && height > 0 && Number.isSafeInteger(duration) && duration > 0)) throw new Error('Không đọc được kích thước hoặc thời lượng: ' + path.basename(sourcePath));
    const rate = String(stream.avg_frame_rate || stream.r_frame_rate || '30/1').split('/').map(Number);
    const fps = rate[1] ? rate[0] / rate[1] : rate[0];
    return { sourcePath, name: path.basename(sourcePath), width, height, duration, fps: Number.isFinite(fps) && fps > 0 ? fps : 30,
        hasAudio: (info.streams || []).some(s => s.codec_type === 'audio'),
        sha256: await hashFile(sourcePath) };
}

function destination(projectDir, item) {
    const ext = path.extname(item.sourcePath || '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(item.sha256 || '') || !extensions.has(ext)) throw new Error('Video nền không hợp lệ.');
    return path.join(projectDir, 'Resources', 'RandomBackgrounds', item.sha256 + ext);
}
function planAssets(projectDir, assets) {
    if (!Array.isArray(assets) || !assets.length || assets.length > 100) throw new Error('Chọn từ 1 đến 100 video nền.');
    return assets.map(item => ({ ...item, materialPath: destination(projectDir, item).replace(/\\/g, '/') }));
}
async function stageAssets(projectDir, assets) {
    for (const item of assets) {
        const dest = destination(projectDir, item);
        if (item.materialPath !== dest.replace(/\\/g, '/')) throw new Error('Đường dẫn video nền không khớp dự án.');
        await fsp.mkdir(path.dirname(dest), { recursive: true });
        try {
            if (await hashFile(dest) !== item.sha256) throw new Error('Tệp video nền hiện có không khớp: ' + item.name);
            continue;
        } catch (err) { if (err.code !== 'ENOENT') throw err; }
        let created = false;
        try {
            await fsp.copyFile(item.sourcePath, dest, fs.constants.COPYFILE_EXCL);
            created = true;
        } catch (err) { if (err.code !== 'EEXIST') throw err; }
        if (await hashFile(dest) !== item.sha256) {
            if (created) await fsp.unlink(dest).catch(() => {});
            throw new Error('Video nền đã thay đổi hoặc tệp đích không khớp: ' + item.name);
        }
    }
}

function resolveSource(projectDir, sourcePath) {
    if (typeof sourcePath !== 'string' || !extensions.has(path.extname(sourcePath).toLowerCase())) throw new Error('Đường dẫn video gốc không hợp lệ.');
    // CapCut stores project-local files using a draft path placeholder.
    const placeholder = /^##_draftpath_placeholder_[^#]+_##[\\/]/i;
    if (placeholder.test(sourcePath)) return path.resolve(projectDir, sourcePath.replace(placeholder, ''));
    return path.isAbsolute(sourcePath) ? sourcePath : path.resolve(projectDir, sourcePath);
}
async function preview(projectDir, item) {
    const ffmpeg = await findTool('ffmpeg');
    if (!ffmpeg) throw new Error('Không tìm thấy FFmpeg. Bạn có thể mở video gốc để kiểm tra.');
    const source = resolveSource(projectDir, item.sourcePath);
    const start = Math.max(0, Number(item.sourceStart) || 0);
    const duration = Math.max(0, Number(item.sourceDuration) || 0);
    return Promise.all([0.1, 0.5, 0.9].map(async fraction => {
        const seconds = (start + duration * fraction) / 1000000;
        const { stdout } = await run(ffmpeg, ['-v','error','-ss',String(seconds),'-i',source,'-frames:v','1','-vf','scale=320:-2','-c:v','mjpeg','-f','image2pipe','pipe:1'],
            { windowsHide: true, timeout: 20000, maxBuffer: 3 * 1024 * 1024, encoding: 'buffer' });
        if (!stdout.length) throw new Error('Không đọc được ảnh xem trước.');
        return 'data:image/jpeg;base64,' + stdout.toString('base64');
    }));
}

module.exports = { inspectVideo, planAssets, stageAssets, preview, resolveSource };
