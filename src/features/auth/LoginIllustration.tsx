export default function LoginIllustration() {
  return <svg className="login-illustration" viewBox="0 0 820 620" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#f7f5ef" /></linearGradient>
      <linearGradient id="laptop" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#393a3b" /><stop offset="1" stopColor="#171819" /></linearGradient>
      <linearGradient id="bookGold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffe98e" /><stop offset="1" stopColor="#ffc928" /></linearGradient>
      <filter id="softShadow" x="-.2" y="-.2" width="1.4" height="1.5"><feGaussianBlur stdDeviation="9" /></filter>
      <filter id="smallShadow" x="-.2" y="-.2" width="1.4" height="1.5"><feGaussianBlur stdDeviation="3" /></filter>
    </defs>

    <ellipse cx="474" cy="349" rx="321" ry="211" fill="#fff5d8" />
    <path d="M408 33c-154 43-262 166-299 330" fill="none" stroke="#ffedbd" strokeWidth="1.5" />
    <circle cx="109" cy="270" r="29" fill="#fff0c9" />

    <g transform="rotate(-11 328 143)">
      <rect x="247" y="80" width="135" height="139" rx="18" fill="#171717" opacity=".08" filter="url(#smallShadow)" />
      <rect x="245" y="72" width="135" height="143" rx="17" fill="#fff" stroke="#d8d5cc" strokeWidth="2" />
      <path d="M245 89a17 17 0 0 1 17-17h101a17 17 0 0 1 17 17v17H245Z" fill="#303132" />
      <rect x="265" y="64" width="8" height="29" rx="4" fill="#303132" />
      <rect x="348" y="64" width="8" height="29" rx="4" fill="#303132" />
      <path d="M267 87v8m83-8v8" stroke="#ffd345" strokeWidth="4" strokeLinecap="round" />
      <g fill="#eeece6"><rect x="264" y="119" width="22" height="22" rx="5" /><rect x="300" y="119" width="22" height="22" rx="5" /><rect x="336" y="119" width="22" height="22" rx="5" /><rect x="264" y="157" width="22" height="22" rx="5" /><rect x="300" y="157" width="22" height="22" rx="5" /></g>
      <rect x="336" y="157" width="22" height="22" rx="5" fill="#ffca2f" />
    </g>

    <circle cx="668" cy="207" r="38" fill="#ffd43f" />
    <path d="m650 207 12 12 25-27" fill="none" stroke="#242526" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m765 248-7 17m27-8-13 13m22 8-17 4" fill="none" stroke="#ffc928" strokeWidth="5" strokeLinecap="round" />

    <ellipse cx="453" cy="507" rx="300" ry="25" fill="#161616" opacity=".11" filter="url(#softShadow)" />

    <g>
      <path d="M95 437h202a18 18 0 0 1 18 18v13H95Z" fill="#fff8e7" stroke="#dedacf" strokeWidth="2" />
      <path d="M95 437h182a18 18 0 0 1 18 18v13H95Z" fill="url(#bookGold)" />
      <path d="M95 474h202a18 18 0 0 1 18 18v13H95Z" fill="#fffdf7" stroke="#d9d6ce" strokeWidth="2" />
      <path d="M95 474h187a18 18 0 0 1 18 18v13H95Z" fill="#424345" />
      <path d="M95 511h202a18 18 0 0 1 18 18v12H95Z" fill="#f8f6ef" stroke="#d9d6ce" strokeWidth="2" />
      <path d="M95 511h183a18 18 0 0 1 18 18v12H95Z" fill="#313234" />
      <path d="M95 451h178m-178 37h181m-181 38h173" stroke="#e8e4db" strokeWidth="2" />
    </g>

    <g transform="rotate(-5 230 386)">
      <rect x="211" y="310" width="12" height="107" rx="6" fill="#333435" />
      <path d="M211 310q6-10 12 0l-1 17h-10Z" fill="#171819" />
      <path d="M211 349h12v11h-12Z" fill="#ffd650" />
      <rect x="244" y="324" width="12" height="101" rx="6" fill="#ffd33e" />
      <path d="M244 324q6-11 12 0l-1 16h-10Z" fill="#333435" />
      <path d="M240 355h19l-5 61q-2 10-9 10h-3q-7 0-8-10Z" fill="#f4f1e7" stroke="#ddd9d0" strokeWidth="2" />
    </g>

    <g transform="rotate(3 523 367)">
      <rect x="326" y="187" width="379" height="292" rx="19" fill="#151617" opacity=".18" filter="url(#smallShadow)" />
      <rect x="318" y="177" width="384" height="293" rx="18" fill="url(#laptop)" />
      <rect x="328" y="187" width="364" height="273" rx="12" fill="url(#screen)" />
      <circle cx="510" cy="182" r="2" fill="#767879" />
      <rect x="353" y="215" width="43" height="43" rx="10" fill="#ffd23e" />
      <path d="m362 234 13-7 13 7-13 7-13-7Zm4 3v8q9 8 18 0v-8l-9 5-9-5Z" fill="none" stroke="#262727" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M410 226h75m-75 14h47" stroke="#e6e4df" strokeWidth="9" strokeLinecap="round" />
      <path d="M411 264h118m-118 14h78" stroke="#e9e7e2" strokeWidth="8" strokeLinecap="round" />
      <path d="M554 212h120v84H554Z" fill="#faf9f6" />
      <path d="M570 279v-13h19v13m9 0v-25h19v25m9 0v-43h19v43m9 0v-60h19v60" fill="#ffd239" />
      <path d="M552 296h125" stroke="#ece9e1" strokeWidth="2" />
      <circle cx="370" cy="321" r="14" fill="#eae8e2" />
      <circle cx="370" cy="365" r="14" fill="#eae8e2" />
      <path d="M363 321q7-11 14 0m-14 2h14m-14 42q7-11 14 0m-14 2h14" fill="none" stroke="#d2d0ca" strokeWidth="3" strokeLinecap="round" />
      <path d="M397 315h90m-90 11h67m-67 33h83m-83 11h60" stroke="#e8e6e1" strokeWidth="7" strokeLinecap="round" />
      <path d="m631 323 8 8 16-19m-24 63 8 8 16-19" fill="none" stroke="#54b67b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M296 468h428l-20 13H314Z" fill="#d1d1cf" />
      <path d="M296 468h428l-12 7H308Z" fill="#f1f0ed" />
      <path d="M448 470h118l-11 6h-96Z" fill="#b9b9b7" />
    </g>
  </svg>
}
