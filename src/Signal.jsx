import { useId } from 'react'

// A paper invoice, a stack of coins and a mechanical adding machine. Decorative only.
export function Signal() {
  const id = 'ledger' + useId().replace(/[^a-zA-Z0-9]/g,'')
  const ink = key => 'url(#' + id + key + ')'
  const paints = {
    paper:['#ffffff','#edfdf7','#ccefe3'], edge:['#35c6ab','#139e83','#088172'],
    bezel:['#68dfc7','#20b69c','#008674'], face:['#36c7ad','#009c88','#007669'],
    base:['#04a58b','#00716a','#034945'], screen:['#dcfff3','#aff4df','#6dddd0'],
    key:['#ffffff','#f8fffd','#c2eae4'], special:['#ffedaa','#ffce69','#ffad39'],
    metal:['#d77c12','#fbae2d','#ffdd7a','#f4a52d','#c77727'],
    coin:['#ffe79b','#ffca56','#ffb733'], side:['#bcf4dc','#58c7a7','#008875'],
  }
  return <svg className="fc-art" viewBox="0 0 460 252" fill="none" aria-hidden="true">
    <defs>
      {Object.entries(paints).map(([name,colors]) =>
        <linearGradient key={name} id={id+name} x1="0%" x2="88%" y1="0%" y2={name==='metal' ? '0%' : '100%'}>
          {colors.map((color,i) => <stop key={i} offset={i/(colors.length-1)} stopColor={color}/>)}
        </linearGradient>)}
      <filter id={id+'shadow'} x="-60%" y="-80%" width="220%" height="260%">
        <feGaussianBlur stdDeviation="10"/>
      </filter>
      <pattern id={id+'grid'} width="23" height="23" patternUnits="userSpaceOnUse" patternTransform="skewX(-25) scale(1 .5)">
        <path d="M0 0 H23 V23" stroke="#35b998" opacity=".25"/>
      </pattern>
    </defs>
    <ellipse cx="263" cy="211" rx="219" ry="58" fill={ink('grid')}/>
    {[137,169,205].map((r,i) => <ellipse key={r} cx="254" cy="191" rx={r} ry={r*.242}
      transform="rotate(-6 254 191)" stroke="#28b491" strokeOpacity={.45-i*.09} strokeDasharray={i===2?'4 5':''}/>)}
    <path d="M12 154 78 99 106 109 169 60M333 118 374 64 400 73 435 26"
      stroke="#31b291" opacity=".52" strokeWidth="1.8" strokeLinecap="round"/>
    {[[78,99],[106,109],[374,64],[400,73],[435,26]].map(([x,y]) =>
      <circle key={x} cx={x} cy={y} r="4" fill="#4bd6ad" stroke="#e1fff7" strokeWidth="2"/>)}
    {[[90,48,1],[290,26,.72],[404,167,1],[383,207,.4],[65,153,.54]].map(([x,y,s]) =>
      <path key={x} transform={'translate('+x+' '+y+') scale('+s+')'} fill="#1aba92" d="M0-10Q1-1 10 0Q1 1 0 10Q-1 1-10 0Q-1-1 0-10Z"/>)}
    <ellipse cx="229" cy="215" rx="145" ry="15" fill="#006e59" opacity=".22" filter={ink('shadow')}/>
    <g transform="translate(100 49) rotate(-13)">
      <path d="M13 1h121q13 0 13 12v153q0 11-12 11H13q-13 0-13-11V13Q0 1 13 1" fill={ink('side')}/>
      <path d="M11 9h122q12 0 12 11v147l-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6V20Q5 9 11 9" fill="#a8e1c9"/>
    </g>
    <g transform="translate(116 46) rotate(-10)">
      <path d="M0 166V9Q0 0 9 0H113L141 28V166l-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6Z"
        fill={ink('paper')} stroke="#fff" strokeWidth="1.5"/>
      <path d="M111 0v24q0 8 9 8h21" fill="#a9dfd1" opacity=".4"/>
      <path d="M113 0v20q0 8 8 8h20" fill="#8de4c7"/>
      <rect x="14" y="18" width="34" height="34" rx="9" fill={ink('edge')}/>
      <path d="m24 25 7 9 7-9M24 34h14M24 39h14M31 34v11" stroke="white" strokeWidth="2.7" strokeLinecap="round"/>
      <path d="M59 26h36M59 38h26" stroke="#51c6a4" strokeWidth="6" strokeLinecap="round"/>
      <path d="M15 64h108" stroke="#7bcbaf" strokeWidth="2" strokeDasharray="4 4"/>
      <path d="M17 78h63M17 90h38M17 102h72" stroke="#b1e4d6" strokeWidth="6" strokeLinecap="round"/>
      {[12,19,16,28,35].map((h,i) => <rect rx="2.5" width="9" height={h} key={i} x={17+i*16} y={145-h} fill="#3dc19f" opacity={.46+.12*i}/>)}
      <path d="m16 126 20-11 19 4 30-23" stroke="#0a9a84" strokeWidth="2.6" strokeLinecap="round"/>
    </g>
    <g transform="matrix(.96 .23 -.28 .88 244 37)">
      <rect x="-6" y="10" rx="21" width="142" height="177" fill="#046b5b" opacity=".3" filter={ink('shadow')}/>
      <rect x="-3" y="10" rx="20" width="142" height="177" fill={ink('base')}/>
      <rect x="-1" y="4" rx="20" width="142" height="177" fill={ink('bezel')}/>
      <rect rx="20" width="142" height="176" fill={ink('face')} stroke="#88f5d8" strokeWidth="2"/>
      <rect x="11" y="12" rx="12" width="120" height="44" fill="#037460"/>
      <rect x="13" y="16" rx="10" width="116" height="39" fill={ink('screen')}/>
      <path d="m20 27 25 0-8 17H13V30Q13 16 23 16h54L62 55H41l14-31Z" fill="white" opacity=".26"/>
      <text x="120" y="45" fill="#136c60" textAnchor="end" fontSize="26" fontFamily="Consolas,monospace" fontWeight="700">1,280</text>
      {Array.from({length:15},(_,i)=>{
        const tall=i===11
        const h=tall ? 42 : 17
        const special=i%4===3
        return <g key={i} transform={'translate('+(14+i%4*30)+' '+(66+Math.floor(i/4)*25)+')'}>
          <rect x="-1.6" y="5" rx="5.5" width="23" height={h} fill="#005749" opacity=".58"/>
          <rect x="-.5" y="3" rx="5.5" width="23" height={h} fill={special?'#d68328':'#82c6b7'}/>
          <rect rx="5.5" width="23" height={h} fill={ink(special?'special':'key')}/>
          <text x="11.5" y={h/2+4} fontFamily="Arial,sans-serif" fontSize={special?15:11} fontWeight="700"
            textAnchor="middle" fill={special?'#945408':'#237864'}>{'789−456+123=0.％'[i]}</text>
        </g>
      })}
    </g>
    {[0,1,2,3].map(i=><g key={i} transform={'translate('+(124+i*1.7)+' '+(209-i*9.2)+')'}>
      <path d="M-34-8v8a34 13 0 0 0 68 0v-8" fill={ink('metal')}/>
      <ellipse cy="-8" rx="34" ry="13" fill={ink('coin')} stroke="#ffed9e" strokeWidth="1.5"/>
      <ellipse cy="-8" rx="27" ry="9.5" stroke="#f0a533" strokeWidth="1.5"/>
      <path d="M-10-13 0-8 10-13M-9-8H9M-9-5H9M0-8v6" stroke="#fff3b7" strokeWidth="2.4" strokeLinecap="round"/>
    </g>)}
  </svg>
}
