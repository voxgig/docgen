"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exampleLanguage = exampleLanguage;
exports.entityExample = entityExample;
exports.opExample = opExample;
exports.firstCall = firstCall;
const sdkgen_1 = require("@voxgig/sdkgen");
// The target's own language module, as sdkgen bound it or as the project
// compiled it under `root`, says how a statement keeps a call's result; with
// no root there is no example. See docs/design/entity-examples.md
function exampleLanguage(v, target) {
    requireHelpers();
    if (null == v.root)
        return undefined;
    const language = (0, sdkgen_1.targetLanguage)({ model: v.model, folder: v.root }, target);
    return 'function' === typeof language?.example?.bind ? language : undefined;
}
const RESULT_NAME = { create: 'created', update: 'updated', patch: 'patched', remove: 'removed' };
function resultName(op, entityVar) {
    if ('list' === op)
        return entityVar + 's';
    if ('load' === op)
        return entityVar;
    return RESULT_NAME[op];
}
// sdkgen's `OP_SUFFIX` keys the ops its Entity components generate; one
// before the patch method keys no `patch`, though apidef emits it.
function methodOps(entity) {
    return (0, sdkgen_1.entityOps)(entity).filter(op => Object.hasOwn(sdkgen_1.OP_SUFFIX, op));
}
function paramsView(op, items) {
    return { op: { [op]: { points: [{ g: { params: items.map(it => ({ n: it.name, t: it.type, r: true })) } }] } } };
}
// dataArg keeps only the required items, which on an apidef model is the id
// alone; the items chosen here go back to sdkgen as params, for its literals.
function updateArg(language, entity, op, idF, idLit) {
    const items = (0, sdkgen_1.requestExampleItems)(entity, op);
    const own = items.filter(it => it.name !== idF && it.name !== 'id');
    const required = own.filter(it => !it.optional);
    const fields = required.concat(own.filter(it => it.optional)).slice(0, Math.max(2, required.length));
    const id = null == idF ? [] : [items.find(it => it.name === idF) ?? { name: idF, type: null }];
    return (0, sdkgen_1.matchArg)(language, paramsView(op, id.concat(fields)), op, idF, idLit);
}
function withArg(language, expr, arg) {
    const args = language.example?.args;
    return expr.replace(/\([^()]*\)$/, '(' + (args ? args(arg) : arg) + ')');
}
const SDKGEN_FLOOR = '>=4.81.0';
const HELPER = {
    OP_SUFFIX: sdkgen_1.OP_SUFFIX,
    entityIdField: sdkgen_1.entityIdField,
    entityOps: sdkgen_1.entityOps,
    exampleVarName: sdkgen_1.exampleVarName,
    idLiteral: sdkgen_1.idLiteral,
    matchArg: sdkgen_1.matchArg,
    primaryOpCall: sdkgen_1.primaryOpCall,
    requestExampleItems: sdkgen_1.requestExampleItems,
    targetLanguage: sdkgen_1.targetLanguage,
};
function requireHelpers() {
    const missing = Object.keys(HELPER).filter(name => null == HELPER[name]);
    if (0 < missing.length)
        throw new Error('entity examples need @voxgig/sdkgen ' + SDKGEN_FLOOR + ', which exports ' + missing.join(', '));
}
function entityExample(entity, language) {
    requireHelpers();
    return methodOps(entity).map(op => opExample(entity, language, op)).join('\n');
}
function opExample(entity, language, op) {
    requireHelpers();
    const idF = (0, sdkgen_1.entityIdField)(entity), entityVar = (0, sdkgen_1.exampleVarName)(entity.name, language);
    const call = (0, sdkgen_1.primaryOpCall)(language, entity.Name, entityVar, op, idF, entity);
    const idLit = (0, sdkgen_1.idLiteral)(entity, op, idF);
    const arg = 'list' === op ? (0, sdkgen_1.matchArg)(language, entity, op, idF, idLit) :
        'update' === op || 'patch' === op ? updateArg(language, entity, op, idF, idLit) : '';
    if (arg && arg !== language.example.noMatch)
        call.expr = withArg(language, call.expr, arg);
    return language.example.bind({ ...call, resultVar: resultName(op, entityVar) });
}
// The README quick start's first call where recorded, else a list, else a load.
function firstCall(entities, quick) {
    requireHelpers();
    const recorded = quick?.calls?.[0];
    const entity = recorded && entities.find(e => e.name === recorded.entity);
    if (entity && methodOps(entity).includes(recorded.op))
        return { entity, op: recorded.op };
    for (const want of ['list', 'load', ''])
        for (const e of entities) {
            const ops = methodOps(e);
            const op = want ? ops.find(o => o === want) : ops[0];
            if (op)
                return { entity: e, op };
        }
    return undefined;
}
//# sourceMappingURL=examples.js.map