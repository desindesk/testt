# Design system

- Only Ant Design 6.7.4 and `@ant-design/icons` are used. No package was added.
- Colours come from the tokens of the Color Foundation. New styles in `tokens.css` have no colour values of their own. Colours that a person gives to a Board note are their own data.
- The dark theme uses the dark algorithm of Ant Design. One token changed: links use the lighter blue of the same palette, because 4.0 to 1 was too little contrast.
- Controls are 32 px, 24 px inside a row, and 44 px where the pointer is a finger. Page titles are 20 px.
- Motion has three lengths: 0.12, 0.18 and 0.24 seconds.
- No coloured edges, gradients or glow were added.
- Icons come from `components/Icons.tsx`. Typed arrows and crosses were replaced.
- `tests/unit/design-system.test.tsx` checks the theme. It was updated because the dark theme now also carries motion and menu sizes. It still fails when a colour is set by hand in the dark theme.

**Open conflict for the owner:** the request mentions "Equilibrium Enhanced", and the repository forbids it. The repository rule was followed.
