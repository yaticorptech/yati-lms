/**
 * The student app's own lesson builder and speech list (session/logic.js, speechText.js), bundled with esbuild as
 * CommonJS, so the audio scripts (makeIndicAudio.js, bundleLetterAudio.js) list exactly the texts the app reads aloud.
 */
const path = require('path');
const Module = require('module');

const loadAppLogic = async (STUDENT = path.join(__dirname, '..', '..', 'yaticorp-lms-student')) => {
    const esbuild = require(path.join(STUDENT, 'node_modules', 'esbuild'));
    const src = path.join(STUDENT, 'src', 'linguistic');
    const out = await esbuild.build({
        stdin: {
            contents: `export { buildLesson } from ${JSON.stringify(path.join(src, 'session', 'logic.js'))};
                       export { stepSpeech, chartSpeech } from ${JSON.stringify(path.join(src, 'speechText.js'))};`,
            resolveDir: src, loader: 'js'
        },
        bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'error',
        // say.js takes only PRAISE from meta.js (which brings React and the API client): a stand-in.
        plugins: [{ name: 'meta-stub', setup(b) {
            b.onResolve({ filter: /^\.\/meta$/ }, () => ({ path: 'meta-stub', namespace: 'stub' }));
            b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const PRAISE = ["Well done!"];', loader: 'js' }));
        } }]
    });
    const m = new Module('app-logic'); m.paths = Module._nodeModulePaths(STUDENT);
    m._compile(out.outputFiles[0].text, path.join(src, 'app-logic.js'));
    return m.exports;
};

module.exports = { loadAppLogic };
