import {
  OP_SUFFIX, entityIdField, entityOps, exampleVarName, idLiteral, matchArg, primaryOpCall, requestExampleItems,
  targetLanguage,
} from '@voxgig/sdkgen'
import type { Language, PrimaryCall } from '@voxgig/sdkgen'

export type ExampleLanguage = Language & { example: { bind: (call: PrimaryCall) => string } }

// The target's own language module, as sdkgen bound it or as the project
// compiled it under `root`, says how a statement keeps a call's result; with
// no root there is no example. See docs/design/entity-examples.md
export function exampleLanguage(v: { model: any, root?: string }, target: any): ExampleLanguage | undefined {
  requireHelpers()
  if (null == v.root) return undefined
  const language = targetLanguage({ model: v.model, folder: v.root }, target)
  return 'function' === typeof language?.example?.bind ? language as ExampleLanguage : undefined
}

const RESULT_NAME: Record<string, string> = { create: 'created', update: 'updated', patch: 'patched', remove: 'removed' }

function resultName(op: string, entityVar: string): string {
  if ('list' === op) return entityVar + 's'
  if ('load' === op) return entityVar
  return RESULT_NAME[op]
}

// sdkgen's `OP_SUFFIX` keys the ops its Entity components generate; one
// before the patch method keys no `patch`, though apidef emits it.
function methodOps(entity: any): string[] {
  return entityOps(entity).filter(op => Object.hasOwn(OP_SUFFIX, op))
}

function paramsView(op: string, items: any[]): any {
  return { op: { [op]: { points: [{ g: { params: items.map(it => ({ n: it.name, t: it.type, r: true })) } }] } } }
}

// dataArg keeps only the required items, which on an apidef model is the id
// alone; the items chosen here go back to sdkgen as params, for its literals.
function updateArg(language: Language, entity: any, op: string, idF: string | null, idLit: string): string {
  const items = requestExampleItems(entity, op)
  const own = items.filter(it => it.name !== idF && it.name !== 'id')
  const required = own.filter(it => !it.optional)
  const fields = required.concat(own.filter(it => it.optional)).slice(0, Math.max(2, required.length))
  const id = null == idF ? [] : [items.find(it => it.name === idF) ?? { name: idF, type: null }]
  return matchArg(language, paramsView(op, id.concat(fields)), op, idF, idLit)
}

function withArg(language: Language, expr: string, arg: string): string {
  const args = language.example?.args
  return expr.replace(/\([^()]*\)$/, '(' + (args ? args(arg) : arg) + ')')
}

const SDKGEN_FLOOR = '>=4.81.0'

const HELPER: Record<string, unknown> = {
  OP_SUFFIX, entityIdField, entityOps, exampleVarName, idLiteral, matchArg, primaryOpCall, requestExampleItems,
  targetLanguage,
}

function requireHelpers(): void {
  const missing = Object.keys(HELPER).filter(name => null == HELPER[name])
  if (0 < missing.length) throw new Error(
    'entity examples need @voxgig/sdkgen ' + SDKGEN_FLOOR + ', which exports ' + missing.join(', '))
}

export function entityExample(entity: any, language: ExampleLanguage): string {
  requireHelpers()
  return methodOps(entity).map(op => opExample(entity, language, op)).join('\n')
}

export function opExample(entity: any, language: ExampleLanguage, op: string): string {
  requireHelpers()
  const idF = entityIdField(entity), entityVar = exampleVarName(entity.name, language)
  const call: PrimaryCall = primaryOpCall(language, entity.Name, entityVar, op, idF, entity)
  const idLit = idLiteral(entity, op, idF)
  const arg = 'list' === op ? matchArg(language, entity, op, idF, idLit) :
    'update' === op || 'patch' === op ? updateArg(language, entity, op, idF, idLit) : ''
  if (arg && arg !== language.example.noMatch) call.expr = withArg(language, call.expr, arg)
  return language.example.bind({ ...call, resultVar: resultName(op, entityVar) })
}

// The README quick start's first call where recorded, else a list, else a load.
export function firstCall(entities: any[], quick?: any): { entity: any, op: string } | undefined {
  requireHelpers()
  const recorded = quick?.calls?.[0]
  const entity = recorded && entities.find(e => e.name === recorded.entity)
  if (entity && methodOps(entity).includes(recorded.op)) return { entity, op: recorded.op }
  for (const want of ['list', 'load', '']) for (const e of entities) {
    const ops = methodOps(e)
    const op = want ? ops.find(o => o === want) : ops[0]
    if (op) return { entity: e, op }
  }
  return undefined
}
