// Isometric ledger and three glass columns. Pure SVG so the banner scales with the host panel.
export function Signal() {
  const rails = [0, 1, 2, 3, 4]
  const arcs = [[134,64],[164,79],[209,99]]
  return <svg className="fc-signal" viewBox="0 0 480 215" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="fc-edge" x1="0" y1="0" x2="1" y2=".4">
        <stop stopColor="#207afa" stopOpacity=".15"/><stop offset=".52" stopColor="#42c5ff"/>
        <stop offset="1" stopColor="#074ed5" stopOpacity=".8"/>
      </linearGradient>
      <linearGradient id="fc-top" x2=".4" y2="1">
        <stop stopColor="#2676ff" stopOpacity=".56"/><stop offset=".65" stopColor="#1262ef" stopOpacity=".38"/>
        <stop offset="1" stopColor="#71f5ff" stopOpacity=".58"/>
      </linearGradient>
      <linearGradient id="fc-glass" x2=".1" y2="1">
        <stop stopColor="#c3ffff"/><stop offset=".24" stopColor="#55eeff" stopOpacity=".9"/>
        <stop offset="1" stopColor="#009dff" stopOpacity=".16"/>
      </linearGradient>
      <linearGradient id="fc-glass-r" x2=".2" y2="1">
        <stop stopColor="#0de8ff"/><stop offset="1" stopColor="#1062ff" stopOpacity=".45"/>
      </linearGradient>
      <radialGradient id="fc-halo">
        <stop stopColor="#20daff" stopOpacity=".76"/><stop offset="1" stopColor="#0756f8" stopOpacity="0"/>
      </radialGradient>
      <pattern id="fc-mesh" width="76" height="36" patternUnits="userSpaceOnUse">
        <path d="M0 18 38 0 76 18 38 36Z" stroke="#59beff" strokeWidth=".6" opacity=".34"/>
        <circle cx="38" r="1.45" fill="#6dcaff" opacity=".65"/>
      </pattern>
      <filter id="fc-glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="3.6"/>
      </filter>
    </defs>
    <path fill="url(#fc-mesh)" d="M0 0h480v215H0z"/>
    <ellipse cx="268" cy="124" rx="190" ry="112" fill="url(#fc-halo)"/>
    {arcs.map(([rx,ry],i) => <ellipse key={rx} cx="268" cy="119" rx={rx} ry={ry}
      stroke="#5bbaff" opacity=".55" strokeWidth={i === 0 ? 1 : .7} strokeDasharray={i === 1 ? '2 6' : undefined}/>)}
    <g stroke="#57ddff" strokeWidth="1">
      <path d="m36 126 76-36 74 35M82 206l73-35 34 16 44-21M364 111l54-26 36 17 38-18M328 76l50-24 43 20 66-31" opacity=".65"/>
      {[[112,90],[155,171],[421,72],[418,85],[168,61],[383,165],[81,147],[363,37],[397,131]].map(([x,y]) =>
        <g transform={'translate('+x+' '+y+')'} key={x}>
          <circle r="5" fill="#0bcfff" filter="url(#fc-glow)"/><circle r="2" fill="#dbffff"/></g>)}
    </g>
    <g transform="translate(268 112) scale(.84)" strokeLinejoin="round">
      {[30,15,0].map((y,i) => <g key={y} transform={'translate(0 '+y+')'}>
        <path d="M-104 0v7q0 4 7 7l88 42q9 4 18 0l88-42q7-3 7-7V0" fill="url(#fc-edge)" stroke="#3d9eff"/>
        <path d="M-98-5 -9-48q9-4 18 0L98-5q13 5 0 11L9 48q-9 4-18 0L-98 6q-13-6 0-11Z"
          fill={i === 2 ? 'url(#fc-top)' : '#1358df'} fillOpacity={i === 2 ? 1 : .68}
          stroke={i === 2 ? '#b6f8ff' : '#53c9ff'} strokeWidth="1.35"/>
        <path d="m-92 9 83 39q9 4 18 0l83-39" stroke="#5fffff" strokeWidth="3.8" filter="url(#fc-glow)"/>
      </g>)}
      <path d="M-82 0 0-39 82 0 0 39Z" fill="#0e5ae6" fillOpacity=".48" stroke="#70eaff" strokeDasharray="3 4"/>
      {rails.map(i => <path key={i} d={`M${-68+14*i} ${-6-7*i} l 82 39`} stroke="#50caff" opacity=".4"/>)}
      {[[34,-15,75],[0,1,55],[-34,17,35]].map(([x,y,height]) =>
        <g key={x} transform={`translate(${x} ${y})`} stroke="#8cfaff" strokeWidth=".9">
          <path d={`M-15 0l15 7V${7-height}l-15-7Z`} fill="url(#fc-glass)"/>
          <path d={`M0 7 15 0v-${height}l-15 7Z`} fill="url(#fc-glass-r)"/>
          <path d={`M-15 -${height}l15 -7 15 7 -15 7Z`} fill="#adffff" stroke="#edffff"/>
          <path d={`M-15 -${height}l15 -7 15 7 -15 7Z`} fill="#99ffff" filter="url(#fc-glow)"/>
        </g>)}
      <path d="M-60-39 -31-65 -15-60 17-89m-14 0h14v14" stroke="#adffff" strokeWidth="2.8" strokeLinecap="round"/>
    </g>
  </svg>
}
