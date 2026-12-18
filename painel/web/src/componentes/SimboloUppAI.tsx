/**
 * Simbolo da UppAI (Identidade Visual Upp Tecnologia 2027). Vetorizado do manual da marca.
 * A cor vem de currentColor: quem usa define (na barra lateral, --up-brand-simbolo).
 */
export function SimboloUppAI({ tamanho = 32, className }: { tamanho?: number; className?: string }) {
  return (
    <svg viewBox="0 0 752 752" width={tamanho} height={tamanho} className={className} aria-hidden="true" focusable="false">
      <path
        transform="translate(0 752) scale(.1 -.1)"
        fill="currentColor"
        d="M3005 7510 c-148 -5 -322 -14 -385 -20 -1357 -137 -2430 -1208 -2596 -2591 -26 -214 -27 -2140 -1 -2319 160 -1118 872 -2014 1903 -2394 458 -169 700 -190 2139 -183 l830 4 145 26 c1342 248 2297 1254 2456 2587 23 192 28 2104 6 2280 -85 678 -372 1269 -847 1746 -466 469 -1059 758 -1705 834 -255 29 -1398 47 -1945 30z m119 -3870 c72 -214 206 -370 401 -466 154 -75 167 -77 548 -82 185 -2 337 -7 337 -10 0 -4 -299 -303 -664 -665 l-664 -657 -99 10 c-534 51 -975 391 -1146 886 -73 212 -72 192 -72 1027 l0 748 665 658 665 658 5 -1026 c5 -965 6 -1029 24 -1081z m2514 2103 l122 -6 0 -661 0 -661 -661 -655 c-364 -360 -666 -657 -672 -659 -7 -3 -8 84 -4 269 4 150 7 747 7 1327 l0 1053 543 0 c299 0 599 -3 665 -7z"
      />
    </svg>
  );
}

/**
 * Logotipo "upp" (so o texto, sem o simbolo), vetorizado do manual da marca.
 * Decorativo: quem usa poe o nome em texto para leitor de tela. Cor por currentColor.
 */
export function LogotipoUpp({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 421 182" className={className} aria-hidden="true" focusable="false">
      <path
        transform="translate(0.000000,182.000000) scale(0.100000,-0.100000)"
        fill="currentColor"
        d="M2023 1736 c-35 -7 -64 -14 -66 -17 -2 -2 -30 -67 -63 -144 l-59 -139 -3 142 -3 142 -194 0 -195 0 0 -824 0 -825 133 55 c72 31 160 67 195 82 l62 26 0 229 0 229 37 -32 c222 -195 640 -115 791 151 103 182 109 450 15 648 -106 222 -366 333 -650 277z m202 -331 c76 -48 109 -115 113 -235 3 -79 0 -105 -17 -152 -81 -212 -390 -213 -465 -1 -61 174 2 361 139 411 60 22 176 10 230 -23z M3450 1736 c-75 -16 -69 -9 -136 -163 l-59 -138 -3 143 -3 142 -194 0 -195 0 0 -825 0 -825 38 16 c20 8 108 45 195 81 l157 66 0 229 0 229 43 -34 c246 -200 664 -103 800 185 150 316 45 715 -224 847 -116 56 -287 76 -419 47z m157 -311 c91 -38 134 -99 152 -212 18 -111 -15 -231 -77 -291 -98 -92 -288 -80 -367 23 -80 106 -80 306 2 413 54 72 199 105 290 67z M40 1353 c0 -482 14 -560 115 -672 103 -113 346 -162 548 -109 l49 13 61 145 62 144 3 -147 3 -147 189 0 190 0 0 570 0 570 -195 0 -195 0 0 -327 c0 -324 0 -329 -24 -379 -68 -146 -308 -185 -381 -62 -19 31 -20 56 -25 398 l-5 365 -197 3 -198 2 0 -367z"
      />
    </svg>
  );
}
