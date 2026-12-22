const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const frames = require('./random-frames');
const assets = require('./random-frame-assets');

const sources = [1, 2].map(n => ({ name: n + '.png', materialPath: `C:/Project/Resources/RandomFrames/${n}.png`, width: 1920, height: 1080 }));
let sequence = 0;
const id = () => String(++sequence);
function fixture() {
    return { fps: 30, materials: { videos: [
        { id: 'v1', type: 'video', path: 'a.mp4' }, { id: 'v2', type: 'video', path: 'b.mov' },
        { id: 'p1', type: 'photo', path: 'c.png' }, { id: 'p2', type: 'video', path: 'd.jpg' },
        { id: 'unknown', path: 'unknown.bin' }
    ] }, tracks: [
        { id: 'main', type: 'video', segments: [
            { id: 'a', material_id: 'v1', target_timerange: { start: 123456, duration: 2345678 } },
            { id: 'p', material_id: 'p1', target_timerange: { start: 3000000, duration: 2000000 } },
            { id: 'b', material_id: 'v2', target_timerange: { start: 5000000, duration: 3000000 } },
            { id: 'q', material_id: 'p2', target_timerange: { start: 8000000, duration: 2000000 } },
            { id: 'x', material_id: 'unknown', target_timerange: { start: 10000000, duration: 1000000 } }
        ] },
        { id: 'other', type: 'video', segments: [
            { id: 'c', material_id: 'v2', target_timerange: { start: 1000000, duration: 3000000 } }
        ] }
    ] };
}

test('maps exactly once to each video clip at its original start and duration, skipping photos', () => {
    const original = fixture();
    const output = frames.apply(original, sources, id, () => 0);
    assert.equal(output.count, 3);
    assert.equal(output.skippedPhotos, 2);
    assert.equal(output.skippedUnknown, 1);
    assert.equal(original.tracks.length, 2);
    assert.deepEqual(output.placements.map(p => [p.start, p.duration]), [[123456, 2345678], [1000000, 3000000], [5000000, 3000000]]);
    const generated = output.data.tracks.filter(t => t[frames.MARKER]);
    assert.equal(generated.length, 2);
    assert.equal(generated.flatMap(t => t.segments).length, 3);
    for (const seg of generated.flatMap(t => t.segments)) assert.equal(seg.source_timerange.duration, seg.target_timerange.duration);
});

test('randomly selects frames and replaces previous generated tracks on reapply', () => {
    const first = frames.apply(fixture(), sources, id, () => 0.9);
    assert.ok(first.placements.every(p => p.name === '2.png'));
    const second = frames.apply(first.data, sources, id, () => 0);
    assert.equal(second.data.tracks.filter(t => t[frames.MARKER]).length, 2);
    assert.equal(second.data.materials.speeds.length, 1);
    assert.ok(second.placements.every(p => p.name === '1.png'));
});

test('rejects projects containing only still images', () => {
    const project = fixture();
    project.materials.videos.forEach(m => { m.type = 'photo'; });
    assert.throws(() => frames.apply(project, sources, id), /Không tìm thấy clip video/);
});

test('randomly samples the requested share of video clips and leaves photos untouched', () => {
    const project = fixture();
    project.tracks = [{ id: 'main', type: 'video', segments: Array.from({ length: 10 }, (_, i) => ({
        id: 'v' + i, material_id: 'v1', target_timerange: { start: i * 1000000, duration: 1000000 }
    })).concat({ id: 'photo', material_id: 'p1', target_timerange: { start: 10000000, duration: 1000000 } }) }];
    const result = frames.apply(project, sources, id, () => 0.5, 30);
    assert.equal(result.count, 3);
    assert.equal(result.eligibleCount, 10);
    assert.equal(result.skippedVideos, 7);
    assert.equal(result.skippedPhotos, 1);
    assert.equal(new Set(result.placements.map(p => p.segmentId)).size, 3);
    assert.ok(result.placements.every(p => p.segmentId !== 'photo' && p.duration === 1000000));
});

test('zero percent clears previous generated tracks and invalid rates are rejected', () => {
    const first = frames.apply(fixture(), sources, id, () => 0);
    const zero = frames.apply(first.data, sources, id, () => 0, 0);
    assert.equal(zero.count, 0);
    assert.equal(zero.data.tracks.filter(t => t[frames.MARKER]).length, 0);
    assert.equal(zero.data.materials.speeds.length, 0);
    for (const rate of [-1, 101, NaN]) assert.throws(() => frames.apply(fixture(), sources, id, () => 0, rate));
});

test('plans and stages PNGs without overwriting different content', async () => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'capcut-frames-test-'));
    try {
        const png = path.join(temp, 'frame.png');
        const project = path.join(temp, 'project');
        await fs.mkdir(project);
        await fs.writeFile(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a6kAAAAASUVORK5CYII=', 'base64'));
        const selected = (await assets.inspectPng(png)).asset;
        const planned = await assets.planAssets(project, [selected]);
        await assets.stageAssets(project, planned);
        await assets.stageAssets(project, planned);
        await fs.writeFile(planned[0].materialPath, 'different');
        await assert.rejects(() => assets.stageAssets(project, planned));
    } finally { await fs.rm(temp, { recursive: true, force: true }); }
});
