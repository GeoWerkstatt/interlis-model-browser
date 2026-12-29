/** Tokens of INTERLIS code (interlisSyntax.js), those the theme colors in a span marked data-token with their kind. */
export const InterlisCode = ({ tokens }) =>
  tokens.map((token, index) =>
    token.kind ? (
      <span key={index} data-token={token.kind}>
        {token.text}
      </span>
    ) : (
      token.text
    ),
  );
