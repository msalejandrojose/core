/**
 * La finca al atardecer, dibujada con los colores del estilo (`--sun`, `--tree`…
 * en `web-boda.css`). Es la portada mientras los novios no ponen su foto.
 */
export default function WeddingSiteScene({
  viewBox = '0 40 1440 380',
}: {
  viewBox?: string;
}) {
  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <circle cx="980" cy="120" r="74" fill="var(--sun)" />
      <path
        d="M0 230Q220 150 470 205T930 175T1440 215V420H0Z"
        fill="var(--far)"
      />
      <path d="M0 290Q300 215 640 262T1440 250V420H0Z" fill="var(--mid)" />
      <ellipse
        cx="493"
        cy="281"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="221"
        cy="295"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="990"
        cy="276"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="194"
        cy="274"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="50"
        cy="284"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="1135"
        cy="281"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="130"
        cy="279"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="1075"
        cy="289"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="363"
        cy="298"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="227"
        cy="280"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="449"
        cy="272"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="1322"
        cy="297"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="543"
        cy="297"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="406"
        cy="277"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="1294"
        cy="299"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="187"
        cy="299"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="1250"
        cy="282"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="1385"
        cy="284"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <ellipse
        cx="1046"
        cy="279"
        rx="13"
        ry="9"
        fill="var(--tree)"
        opacity="0.55"
      />
      <path
        d="M596 318C576 279 584 214 596 188C608 214 616 279 596 318Z"
        fill="var(--tree)"
      />
      <path
        d="M570 320C550 291 558 243 570 224C582 243 590 291 570 320Z"
        fill="var(--tree)"
      />
      <path
        d="M898 318C878 283 886 224 898 200C910 224 918 283 898 318Z"
        fill="var(--tree)"
      />
      <path d="M690 176h52v140h-52z" fill="var(--house)" />
      <path d="M682 178l34-26 34 26z" fill="var(--roof)" />
      <path d="M708 214v-12a8 8 0 0 1 16 0v12z" fill="var(--win)" />
      <path d="M622 236h252v82h-252z" fill="var(--house)" />
      <path d="M612 238l22-26h228l22 26z" fill="var(--roof)" />
      <path d="M640 318v-40a15 15 0 0 1 30 0v40z" fill="var(--win)" />
      <path d="M684 318v-40a15 15 0 0 1 30 0v40z" fill="var(--win)" />
      <path d="M728 318v-40a15 15 0 0 1 30 0v40z" fill="var(--win)" />
      <path d="M772 318v-40a15 15 0 0 1 30 0v40z" fill="var(--win)" />
      <path d="M816 318v-40a15 15 0 0 1 30 0v40z" fill="var(--win)" />
      <path d="M0 340Q360 290 760 318T1440 306V420H0Z" fill="var(--ground)" />
      <path d="M55 372q3 -24 -7 -51h15q-3 27 7 51z" fill="var(--trunk)" />
      <ellipse cx="26" cy="304" rx="34" ry="26" fill="var(--tree)" />
      <ellipse cx="91" cy="301" rx="37" ry="27" fill="var(--tree)" />
      <ellipse cx="60" cy="277" rx="41" ry="31" fill="var(--tree)" />
      <path d="M186 352q2 -17 -5 -36h11q-2 19 5 36z" fill="var(--trunk)" />
      <ellipse cx="166" cy="304" rx="24" ry="18" fill="var(--tree)" />
      <ellipse cx="212" cy="302" rx="26" ry="19" fill="var(--tree)" />
      <ellipse cx="190" cy="285" rx="29" ry="22" fill="var(--tree)" />
      <path d="M294 388q4 -27 -8 -57h17q-4 30 8 57z" fill="var(--trunk)" />
      <ellipse cx="262" cy="312" rx="38" ry="28" fill="var(--tree)" />
      <ellipse cx="334" cy="308" rx="42" ry="30" fill="var(--tree)" />
      <ellipse cx="300" cy="282" rx="46" ry="34" fill="var(--tree)" />
      <path d="M426 356q2 -18 -5 -38h11q-2 20 5 38z" fill="var(--trunk)" />
      <ellipse cx="405" cy="306" rx="25" ry="19" fill="var(--tree)" />
      <ellipse cx="452" cy="304" rx="28" ry="20" fill="var(--tree)" />
      <ellipse cx="430" cy="286" rx="30" ry="22" fill="var(--tree)" />
      <path d="M1006 352q3 -18 -5 -39h12q-3 21 5 39z" fill="var(--trunk)" />
      <ellipse cx="984" cy="300" rx="26" ry="20" fill="var(--tree)" />
      <ellipse cx="1033" cy="297" rx="29" ry="21" fill="var(--tree)" />
      <ellipse cx="1010" cy="279" rx="31" ry="23" fill="var(--tree)" />
      <path d="M1124 384q4 -27 -8 -57h17q-4 30 8 57z" fill="var(--trunk)" />
      <ellipse cx="1092" cy="308" rx="38" ry="28" fill="var(--tree)" />
      <ellipse cx="1164" cy="304" rx="42" ry="30" fill="var(--tree)" />
      <ellipse cx="1130" cy="278" rx="46" ry="34" fill="var(--tree)" />
      <path d="M1256 354q3 -18 -5 -39h12q-3 21 5 39z" fill="var(--trunk)" />
      <ellipse cx="1234" cy="302" rx="26" ry="20" fill="var(--tree)" />
      <ellipse cx="1283" cy="299" rx="29" ry="21" fill="var(--tree)" />
      <ellipse cx="1260" cy="281" rx="31" ry="23" fill="var(--tree)" />
      <path d="M1374 392q4 -28 -8 -60h18q-4 32 8 60z" fill="var(--trunk)" />
      <ellipse cx="1340" cy="312" rx="40" ry="30" fill="var(--tree)" />
      <ellipse cx="1416" cy="308" rx="44" ry="32" fill="var(--tree)" />
      <ellipse cx="1380" cy="280" rx="48" ry="36" fill="var(--tree)" />
      <path
        d="M500 262Q720 340 940 256"
        fill="none"
        stroke="var(--light)"
        strokeWidth="1.5"
      />
      <circle cx="544" cy="273" r="4" fill="var(--light)" />
      <circle cx="588" cy="284" r="4" fill="var(--light)" />
      <circle cx="632" cy="292" r="4" fill="var(--light)" />
      <circle cx="676" cy="297" r="4" fill="var(--light)" />
      <circle cx="720" cy="299" r="4" fill="var(--light)" />
      <circle cx="764" cy="295" r="4" fill="var(--light)" />
      <circle cx="808" cy="289" r="4" fill="var(--light)" />
      <circle cx="852" cy="281" r="4" fill="var(--light)" />
      <circle cx="896" cy="270" r="4" fill="var(--light)" />
    </svg>
  );
}
