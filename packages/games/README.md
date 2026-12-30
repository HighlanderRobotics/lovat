# @lovat/games

Dependency-free season definitions. Import a season explicitly from
`@lovat/games/2026` or use the named `season2026` namespace at the root.
Keep action and position arrays in wire order. Historical reports store their numeric indices.

Add new seasons in their own directory. Keep TypeBox schemas in
`@lovat/contracts/games/2026` and retain legacy validators in @lovat/api
while those endpoints are supported. Calculations, assessment, predictors
and registration live in [@lovat/analysis](../analysis/README.md).
Run npm ci and npm test in this directory to check the wire constants.
