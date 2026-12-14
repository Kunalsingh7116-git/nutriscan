import { useId } from 'react';
import './FoodAvatar.css';

const palette = {
  avocado: ['#def7ca', '#ffffb9', '#b6dc46', '#508a28', 42],
  berry: ['#ffe0ea', '#ffb0a8', '#ff4452', '#c41746', 51],
  ramen: ['#d4efff', '#b7f5ff', '#58beee', '#3471c7', 65],
  croissant: ['#fff1cb', '#fff39b', '#ffa237', '#c65514', 46],
  melon: ['#d2f7ea', '#ffb9a5', '#ff5261', '#da2f4e', 50],
  flame: ['#ffe1cb', '#fff695', '#ffad1c', '#ff5221', 60],
};

function Face({ kind, y }) {
  return <g transform={'translate(50 ' + y + ')'} fill="#352029">
    {[-1, 1].map(side => <g key={side} transform={'translate(' + side * 12 + ' 0)'}>
      <ellipse cx={side * 4} cy="5" rx="4.3" ry="2.5" fill="#ff6b77" opacity=".78" />
      {kind === 'melon' ? <>
        <path d="M-11-6H11Q11 8 0 8T-11-6" />
        <path d="M-6 1l4-4m0 6 4-4" stroke="white" opacity=".7" strokeWidth="2" />
      </> : (kind === 'ramen' && side === 1) || kind === 'croissant' ?
        <path d="M-4 1Q0-6 4 1" fill="none" stroke="#352029" strokeWidth="3" strokeLinecap="round" /> :
        <g className="food-eye"><ellipse rx="3.5" ry="4.7" /><circle cx="-1" cy="-1.7" r="1.35" fill="white" /></g>}
    </g>)}
    {kind === 'melon' && <path d="M-4 -4H4" stroke="#352029" strokeWidth="3"/>}
    <path d="M-5 5Q0 6 5 5Q4 12 0 12T-5 5" />
    <path d="M-3 10Q0 7 3 10Q0 14-3 10" fill="#ff8996" />
  </g>;
}

export default function FoodAvatar({ avatar }) {
  const id = useId();
  const kind = avatar.slice(5);
  const [bg, light, mid, dark, y] = palette[kind];
  const paint = 'url(#' + id + ')';
  return <svg className={'food-avatar face-' + kind} aria-hidden="true" viewBox="0 0 100 100" style={{ background: bg }}>
    <defs>
      <radialGradient id={id} cx=".34" cy=".25" r=".75">
        <stop stopColor={light} /><stop offset=".62" stopColor={mid} /><stop offset="1" stopColor={dark} />
      </radialGradient>
      <radialGradient id={id + '-pit'} cx=".32" cy=".2" r=".8">
        <stop stopColor="#f3b969" /><stop offset="1" stopColor="#883818" />
      </radialGradient>
    </defs>
    <ellipse cx="50" cy="88" rx="24" ry="4" fill={dark} opacity=".16" />
    <g className="food-character" fill={paint} strokeLinejoin="round">
      {kind === 'avocado' && <>
        <path d="M50 10C29 10 31 30 21 49C5 80 33 91 50 91S95 80 79 49C69 30 71 10 50 10Z" fill="#24753a" />
        <path d="M50 15C34 15 33 38 24 53C13 77 36 85 50 85S87 77 76 53C67 38 66 15 50 15Z" stroke="#85b834" strokeWidth="2" />
        <circle cx="50" cy="69" r="14" fill={'url(#' + id + '-pit)'} /><ellipse cx="45" cy="63" rx="4" ry="2.7" fill="#ffedbe" />
        <path d="M39 31Q41 22 47 22" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none"/>
      </>}
      {kind === 'berry' && <>
        <path d="M50 22Q95 12 84 49Q75 82 50 89Q25 82 16 49Q5 12 50 22Z" />
        {[[26,36],[40,38],[60,38],[74,36],[22,48],[78,48],[35,65],[65,65],[43,75],[57,75]].map(([x,v]) =>
          <ellipse key={x} cx={x} cy={v} rx="1.6" ry="2.6" fill="#ffe19b" />)}
        <path d="M50 20Q38 6 25 14L38 23L25 29Q38 32 45 26L50 36L56 26Q68 32 76 26L63 21L72 11Q60 9 54 18L51 7Z" fill="#46a44e" />
        <ellipse cx="23" cy="32" rx="3" ry="6" fill="white" opacity=".7" transform="rotate(32 23 32)" />
      </>}
      {kind === 'ramen' && <>
        <path d="M55 44L80 11M61 46L89 19" stroke="#955627" strokeLinecap="round" strokeWidth="4"/>
        <ellipse cx="50" cy="47" rx="39" ry="13" fill="#fff" />
        <ellipse cx="50" cy="47" rx="35" ry="10" fill="#e78c2a" />
        <circle cx="32" cy="39" r="13" fill="#fffdf5" /><circle cx="32" cy="39" r="8" fill="#ffbc19" />
        <path d="M44 37q8-12 16 1t15 0M40 46q10-13 18-2t20-1" stroke="#ffe08c" strokeWidth="5" fill="none" />
        <path d="M11 46Q50 61 89 46Q83 86 50 86T11 46Z" stroke="#fff" strokeWidth="3"/>
      </>}
      {kind === 'croissant' && <>
        <path d="M26 41Q-2 65 27 79Q34 82 30 72L44 53M74 41Q102 65 73 79Q66 82 70 72L56 53" />
        <path d="M29 31Q6 36 15 64L38 57M71 31Q94 36 85 64L62 57" stroke="#da7116" strokeWidth="2" />
        <path d="M23 31Q50 6 77 31L69 57Q50 67 31 57Z" stroke="#ffce5c" strokeWidth="3" />
        <path d="M34 31Q45 23 53 25" fill="none" stroke="#fff4b2" strokeWidth="5" strokeLinecap="round"/>
      </>}
      {kind === 'melon' && <>
        <path d="M8 59L50 13L92 59Q50 115 8 59" fill="#198855"/>
        <path d="M10 56L50 13L90 56Q50 105 10 56" fill="#c0ed82"/>
        <path d="M12 54L46 14Q50 9 54 14L88 54Q50 96 12 54" />
        <path d="M43 33l-1 3M55 26l1 3M63 36l1 3" stroke="#693438" strokeWidth="3" strokeLinecap="round" />
      </>}
      {kind === 'flame' && <>
        <path d="M48 8Q77 23 71 44L80 32C100 68 77 90 50 90S3 67 21 33L30 45Q31 29 45 29Q52 23 48 8" />
        <path d="M51 38Q93 83 51 86Q12 84 36 51L39 59Z" fill="#ffdf56" />
        <path d="M25 62Q26 74 34 77" stroke="#fff6ae" strokeWidth="4" fill="none" strokeLinecap="round"/>
      </>}
      <Face kind={kind} y={y} />
    </g>
  </svg>;
}
