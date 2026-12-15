"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withShape = withShape;
const docgen_1 = require("../dist/docgen");
// An sdkgen with applyFacts computes every fact first; the shape's own then
// replace what it says about the credential.
function withShape(m, shape) {
    (0, docgen_1.withFacts)(m);
    const fact = m.main.kit.fact ?? {};
    m.main.kit.fact = { ...fact, ...shape, auth: { ...fact.auth, ...shape.auth },
        env: { ...fact.env, ...shape.env }, quick: { ...fact.quick, readme: { ...fact.quick?.readme, ...shape.quick?.readme } } };
    return m;
}
//# sourceMappingURL=shape.js.map