const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

const digest = buffer => crypto.createHash('sha256').update(buffer).digest('hex');

async function inspectPng(sourcePath) {
    if (typeof sourcePath !== 'string' || path.extname(sourcePath).toLowerCase() !== '.png') {
        throw new Error('Chỉ hỗ trợ khung ảnh PNG.');
    }
    const stat = await fs.stat(sourcePath);
    if (!stat.isFile() || stat.size > 100 * 1024 * 1024) throw new Error('PNG phải là tệp và nhỏ hơn 100 MB.');
    const bytes = await fs.readFile(sourcePath);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (bytes.length < 33 || !bytes.subarray(0, 8).equals(signature) || bytes.toString('ascii', 12, 16) !== 'IHDR') {
        throw new Error('Tệp PNG không hợp lệ: ' + path.basename(sourcePath));
    }
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (!width || !height) throw new Error('Kích thước PNG không hợp lệ.');
    return { bytes, asset: { sourcePath, name: path.basename(sourcePath), width, height, sha256: digest(bytes) } };
}

function destination(projectDir, sha256) {
    if (!/^[a-f0-9]{64}$/.test(sha256 || '')) throw new Error('Mã kiểm tra PNG không hợp lệ.');
    return path.join(projectDir, 'Resources', 'RandomFrames', sha256 + '.png');
}

async function planAssets(projectDir, selected) {
    if (!Array.isArray(selected) || !selected.length || selected.length > 200) throw new Error('Chọn từ 1 đến 200 khung PNG.');
    const assets = [];
    const seen = new Set();
    for (const item of selected) {
        const { asset } = await inspectPng(item.sourcePath);
        if (asset.sha256 !== item.sha256) throw new Error('Khung đã thay đổi. Hãy chọn lại: ' + asset.name);
        if (seen.has(asset.sha256)) continue;
        seen.add(asset.sha256);
        assets.push({ ...asset, materialPath: destination(projectDir, asset.sha256).replace(/\\/g, '/') });
    }
    return assets;
}

async function stageAssets(projectDir, assets) {
    for (const item of assets) {
        const { bytes, asset } = await inspectPng(item.sourcePath);
        if (asset.sha256 !== item.sha256) throw new Error('Khung đã thay đổi trước khi lưu: ' + asset.name);
        const dest = destination(projectDir, asset.sha256);
        if (item.materialPath !== dest.replace(/\\/g, '/')) throw new Error('Đường dẫn khung không khớp dự án.');
        await fs.mkdir(path.dirname(dest), { recursive: true });
        try {
            await fs.writeFile(dest, bytes, { flag: 'wx' });
        } catch (err) {
            if (err.code !== 'EEXIST') throw err;
            if (digest(await fs.readFile(dest)) !== asset.sha256) throw new Error('Tệp khung hiện có bị sai: ' + dest);
        }
    }
}

module.exports = { inspectPng, planAssets, stageAssets };
