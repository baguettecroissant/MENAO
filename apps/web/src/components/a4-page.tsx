/**
 * Page A4 d'un document à imprimer, avec sa marge en millimètres (ADR 0549). iPhone et iPad gardent
 * leurs propres marges (14 mm, et un pied de page) et agrandissent tout le document dès qu'une marge
 * est demandée : elle ne leur est pas donnée. L'échelle se règle avec `print-scale` (`globals.css`).
 */
export function A4Page({ margin }: { margin: number }) {
  return (
    <style>
      {`@page { size: A4; } @supports not (-webkit-touch-callout: none) { @page { margin: ${margin}mm; } }`}
    </style>
  );
}
