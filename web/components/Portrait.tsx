const ink = '#402832';
const paper = '#fffaf0';

function eye(x: number, y: number) {
  return (
    <g stroke="none">
      <ellipse cx={x} cy={y} rx="3.3" ry="4" fill={ink} />
      <circle cx={x - 1} cy={y - 1.3} r="1.15" fill="white" />
    </g>
  );
}

function cheeks(y: number) {
  return (
    <g stroke="none" fill="#ff8586">
      <ellipse cx="16.5" cy={y} rx="4.2" ry="2.7" />
      <ellipse cx="47.5" cy={y} rx="4.2" ry="2.7" />
    </g>
  );
}

const faces = [
  // 白兔
  <g fill={paper}>
    <path d="M16 27C3 3 21-4 28 21Q32 20 36 21C43-4 61 3 48 27C62 45 49 56 32 56S2 45 16 27Z" />
    <path d="M21 22L17 13M43 22L47 13" stroke="#ff93a1" strokeWidth="4.5" />
    {cheeks(43)}
    {eye(22, 36)}
    {eye(42, 36)}
    <path d="M26 44Q29 48 32 43Q35 48 38 44" fill="none" />
    <path d="M29 40Q32 38 35 40L32 43Z" stroke="#d74e66" fill="#d74e66" strokeWidth="1.5" />
  </g>,
  // 眨眼橘猫
  <g fill="#ffa84a">
    <path d="M10 29L12 13Q13 9 17 12L26 18Q32 16 38 18L47 12Q51 9 52 13L54 29C65 56 26 62 12 48Q5 41 10 29Z" />
    <path d="M15 23L16 16L22 21ZM49 23L48 16L42 21Z" fill="#ef6c60" stroke="none" />
    <path d="M26 21L27 24M32 20V26M38 21L37 24" stroke="#c45f2b" strokeWidth="3.5" />
    <ellipse cx="32" cy="43" rx="13" ry="8.5" fill="#fff0cc" stroke="none" />
    {eye(22, 34)}
    <path d="M38 35Q41 29 45 35M26 43Q29 47 32 42Q35 47 38 43" fill="none" />
    <path d="M29.5 39H34.5L32 42Z" fill={ink} />
    <path d="M16 39L6 37M16 43L8 45M48 39L58 37M48 43L56 45" strokeWidth="2" />
  </g>,
  // 熊猫
  <g fill="#302f43" stroke="#302f43">
    <circle cx="17" cy="18" r="9.5" />
    <circle cx="47" cy="18" r="9.5" />
    <path d="M8 37C8 23 18 14 32 14S56 23 56 37C56 61 8 61 8 37Z" fill={paper} />
    <ellipse cx="21" cy="33" rx="7.3" ry="9" transform="rotate(32 21 33)" />
    <ellipse cx="43" cy="33" rx="7.3" ry="9" transform="rotate(-32 43 33)" />
    <circle cx="23" cy="31" r="2.3" fill="white" stroke="none" />
    <circle cx="41" cy="31" r="2.3" fill="white" stroke="none" />
    {cheeks(43)}
    <path d="M29 39Q32 37 35 39L32 41Z" />
    <path d="M27.5 44Q32 50 36.5 44" fill="none" />
  </g>,
  // 青蛙
  <g stroke="#244239">
    <path d="M11 27C6 10 24 4 30 17H34C40 4 58 10 53 27C66 42 50 54 32 54S-2 42 11 27Z" fill="#83df6b" />
    <g fill={paper} stroke="none">
      <circle cx="20" cy="22" r="7.8" />
      <circle cx="44" cy="22" r="7.8" />
      <ellipse cx="32" cy="42" rx="16" ry="9" fill="#dbffa3" />
    </g>
    {eye(21, 22)}
    {eye(43, 22)}
    {cheeks(35)}
    <path d="M22 36Q32 39 42 36Q32 55 22 36Z" fill="#ec637b" />
  </g>,
  // 垂耳小狗
  <g fill="#ffd18b">
    <path d="M11 35C11 20 20 12 32 12S53 20 53 35C58 59 6 59 11 35Z" />
    <path d="M23 15C12 9 4 23 5 34S16 36 18 28ZM41 15C52 9 60 23 59 34S48 36 46 28Z" fill="#a95c40" />
    <path d="M29 16Q32 14 35 16L37 34C51 41 42 50 32 50S13 41 27 34Z" fill={paper} stroke="none" />
    {eye(22, 32)}
    {eye(42, 32)}
    <path d="M27 43V48C27 58 37 58 37 48V43Z" fill="#ff8091" />
    <path d="M24 42Q28 46 32 41Q36 46 40 42" fill={paper} />
    <path d="M28 37Q32 35 36 37Q32 45 28 37Z" fill={ink} />
  </g>,
];

const backgrounds = ['#ff98af', '#87ebda', '#ffc45a', '#ffad87', '#aeeccb'];

export function Portrait({ seat }: { seat: number }) {
  return (
    <svg className="portrait" aria-hidden="true" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="32" fill={backgrounds[seat]} />
      <g stroke={ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        {faces[seat]}
      </g>
    </svg>
  );
}
