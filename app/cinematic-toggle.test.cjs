const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'renderer.js'), 'utf8');
const start = source.indexOf('async function processProject()');
const end = source.indexOf('// STOCK LAYER SYNC', start);
const processSource = source.slice(start, source.lastIndexOf('// ============================================', end));

function setup({enabled=false, transition=false, srt=true, style='custom-mix'} = {}) {
    const project = {fps:30, tracks:[{type:'video',segments:[{
        id:'a', material_id:'v', target_timerange:{start:0,duration:1000000},
        common_keyframes:[{property_type:'KFTypeScaleX',keyframe_list:[{values:[1]}]}]
    }]}]};
    const controls = {
        cinematicToggle:{checked:enabled}, transitionToggle:{checked:transition},
        animationType:{value:style}
    };
    const calls = {timing:0, finish:0, save:0, transitions:0, notices:[]};
    const ctx = {
        projectData:project, processedData:null, currentFilePath:'draft_content.json',
        srtData:srt ? [{start:0,end:1000000}] : [],
        document:{getElementById:id=>controls[id] || {style:{},value:'',checked:false}},
        log(){}, showNotification:m=>calls.notices.push(m),
        getMainVideoTrack:p=>p.tracks[0],
        buildTimingContext:()=>({videoMaterials:new Map([['v',{type:'photo'}]])}),
        snapEntriesToFrameGrid:x=>x, smartMapSRT:()=>{throw Error('unexpected remap')},
        applyClipTiming:()=>{calls.timing++;return 'unchanged'},
        updateProgressBar(){}, finishProcessing(){calls.finish++},
        getCustomMixSelection:()=>[], processTransitions:()=>{calls.transitions++;return 1},
        saveProject:async()=>{calls.save++},
        electronAPI:{readProject:async()=>({data:JSON.parse(JSON.stringify(project)),filePath:'draft_content.json'}),
            checkCapCutRunning:async()=>({running:false})},
        setTimeout
    };
    ctx.window=ctx;
    vm.createContext(ctx);
    vm.runInContext(processSource, ctx);
    return {ctx,calls,project};
}

test('disabled cinematic preserves existing keyframes while SRT timing runs', async()=>{
    const {ctx,calls,project}=setup();
    await ctx.processProject();
    assert.equal(calls.timing,1);
    assert.equal(calls.finish,1);
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.processedData.tracks[0].segments[0].common_keyframes)),
        project.tracks[0].segments[0].common_keyframes);
});
test('disabled cinematic allows transition-only without SRT', async()=>{
    const {ctx,calls}=setup({transition:true,srt:false});
    await ctx.processProject();
    assert.equal(calls.transitions,1);
    assert.equal(calls.save,1);
    assert.equal(calls.finish,0);
});
test('no enabled feature and no SRT does not process or save', async()=>{
    const {ctx,calls}=setup({srt:false});
    await ctx.processProject();
    assert.equal(ctx.processedData,null);
    assert.equal(calls.save,0);
    assert.equal(calls.notices.length,1);
});
test('enabled cinematic still applies the selected style', async()=>{
    const {ctx,calls}=setup({enabled:true,style:'none'});
    await ctx.processProject();
    assert.equal(calls.finish,1);
    assert.equal(ctx.processedData.tracks[0].segments[0].common_keyframes.length,0);
});
