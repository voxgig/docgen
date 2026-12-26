# Entity examples

Each entity reference page carries one code block per SDK target, showing
each operation the SDK generates a method for, called with the entity's real
parameter and field names. The block assumes the `client` that the target's own SDK page
constructs, and links to that page.

## Phrasing shared with sdkgen

The call expression (entity accessor, method spelling, argument literals)
is sdkgen's `primaryOpCall`, so the examples share sdkgen's phrasing of a
primary operation call. How the language keeps the result
(`const x = await`, `x, err :=`, `$x = ...;`) is the `example.bind` part of
the target's language module, and docgen adds the result name per
operation. A change to how sdkgen phrases a call, or to how a module keeps
a result, reaches the reference without a docgen change.

That is a shared helper, not parity with a generated README. Of sdkgen's
own components only `ReadmeErrors` renders through `primaryOpCall`; each
`ReadmeQuick_<lang>` phrases its calls itself, and some of them differ.
Ruby's README calls `client.Pet.list`, where the examples show
`client.Pet.list()`.

The language of a target is the one its own module, `Language_<target>.ts`,
exports as `LANG`, read through sdkgen's `targetLanguage`: from the model
sdkgen bound for the generation, or, when docgen runs on its own, from the
project's compiled copy under `.sdk/dist/cmp/<target>/`. An alias reads the
copy `target add` made of its origin's module. A target gets an example only
when its module answers `example.bind`; one whose module does not, or that
supplies no module, renders no example rather than a guessed one.

## Which operations render

Only the operations sdkgen generates an entity method for, which are the keys
of sdkgen's `OP_SUFFIX`. sdkgen's `entityOps` appends every active operation,
and apidef emits `patch` as its own operation for an item route declaring both
PUT and PATCH. An sdkgen that generates a `patch` method keys it in
`OP_SUFFIX`, and the examples call it as `patched`; an older one does not,
and the examples leave it out rather than call a method no target declares.
Keying off `OP_SUFFIX` means the set follows sdkgen rather than a copy of it
here.

## The argument a call carries

`primaryOpCall` phrases `list` without a match. A nested entity's list still
needs its parent keys, so docgen takes `matchArg` for `list` and substitutes
it into the argument position when it is non-empty.

`update` and `patch` need the same substitution. `dataArg` keeps only the
required items of the operation's shape, and an apidef point declares the path identifier as
required, so on a real model the call collapses to the identifier alone with
nothing to update. Docgen chooses the items the way the `ReadmeQuick_<lang>`
components do — the identifier, then the required items that are not the
identifier, then enough optional ones to reach two — and renders them through
`matchArg`, handing them back as the op's params. The items are sdkgen's
`requestExampleItems`: the members of the operation's shape, with each header
and cookie the definition requires, and without a member the model only
assumes the request takes. Every literal is still
spelled by sdkgen, and the identifier reads as it does in the `load` call
beside it rather than as a bare field value.

## Adding a language

A target's language module answers `example.bind`, with the other parts of
`example` that `primaryOpCall` and `matchArg` read. Docgen needs no change,
and a target that a package supplies gets examples the same way.

## What the examples claim

The examples are rendered from the model and are not compiled or executed;
the page says so. Tests pin the rendered text per language.
