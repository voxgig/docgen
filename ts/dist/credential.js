"use strict";
// What the client takes as a credential, and what a setup fragment sets, read
// from the facts sdkgen computes so a page agrees with the README sdkgen
// writes. Without facts (sdkgen before 4.61, or a hand-built model) the
// declared scheme is the only evidence: the fragment sets a credential when
// one is declared, and the secret too for HTTP Basic.
Object.defineProperty(exports, "__esModule", { value: true });
exports.credential = credential;
const envPrefix = (model) => String(model.name).replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toUpperCase();
const optionName = (path, fallback) => Array.isArray(path) ? path.join('.') : 'string' === typeof path && path ? path : fallback;
function declared(model) {
    const info = model.main.kit.info ?? {};
    const security = info.security ?? {};
    const type = String(security.type || '').toLowerCase();
    const basic = 'http' === type && /^basic$/i.test(String(security.scheme || security.prefix || ''));
    return { takes: !!(type || true === info.auth), secret: basic };
}
function credential(model) {
    const fact = model.main.kit.fact ?? {};
    const auth = fact.auth, quick = fact.quick?.readme, env = fact.env ?? {};
    const prefix = envPrefix(model);
    let takes, secret, sets, source;
    if (auth) {
        const needs = Array.isArray(auth.needs) ? auth.needs : null;
        takes = needs ? 0 < needs.length : !!auth.apikey;
        secret = takes && !!auth.secret;
        sets = 'boolean' === typeof quick?.key ? quick.key : takes;
        source = 'boolean' === typeof quick?.key ? 'quick' : 'auth';
    }
    else {
        ({ takes, secret } = declared(model));
        sets = takes;
        source = 'declared';
    }
    const needs = Array.isArray(auth?.needs) ? auth.needs : [];
    return {
        shape: !sets ? 'none' : secret ? 'keyAndSecret' : 'key',
        takes, secret, required: true === auth?.required,
        note: sets || takes ? String(quick?.note || '') : '',
        option: optionName(needs[0], 'apikey'),
        secretOption: optionName(needs[1], 'secret'),
        env: env.apikey || prefix + '_APIKEY',
        secretEnv: env.secret || prefix + '_SECRET',
        source,
    };
}
//# sourceMappingURL=credential.js.map