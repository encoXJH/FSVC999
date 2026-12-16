// Coordinates in the original square portraits, normalized to 1000 units.
const lips=new Map(Object.entries({
  chen:[524,550,42], fang:[520,555,33], huang:[517,563,31],
  li:[520,555,36], qian:[516,555,33], zheng:[516,563,32], zhou:[516,555,30]
}));

export function voiceFace(host,speaker,small=true){
  if(!lips.has(speaker) || !document.createElementNS) return false;
  const [x,y,r]=lips.get(speaker);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox',small?'202 137 612 612':'0 0 1000 1000');
  svg.setAttribute('preserveAspectRatio','xMidYMid slice');
  svg.setAttribute('aria-hidden','true');
  svg.style.cssText='display:block;width:100%;height:100%;border-radius:inherit;overflow:hidden';
  svg.innerHTML=`<image width="1000" height="1000" href="/assets/game/portraits/${speaker}.webp"/>
    <g transform="translate(${x} ${y})" fill="#401f22">
    <g transform="scale(0)"><path d="M-${r} 0 Q0 -10 ${r} 0 Q0 76 -${r} 0"/>
    <path fill="#ac5955" d="M-15 30 Q0 21 15 30 Q0 42 -15 30"/>
    <path fill="#f0d4bc" d="M-19 0 Q0 -4 19 0 L16 6 H-16Z"/></g></g>`;
  host.textContent='';
  host.appendChild(svg);
  const jaw=svg.querySelector('g g');
  host.moveJaw=value=>jaw.setAttribute('transform',`scale(${.76+.24*value} ${value})`);
  return true;
}

// Measure a short window on the playback clock. No microphone or second audio graph.
export function opening(samples,rate,seconds){
  const mid=Math.floor(rate*seconds);
  if(mid<0 || mid>=samples.length) return 0;
  const radius=Math.ceil(rate*.024);
  let energy=0,n=0;
  for(let i=Math.max(0,mid-radius);i<Math.min(samples.length,mid+radius);i+=3){
    energy+=samples[i]**2;
    n++;
  }
  return Math.min(1,Math.max(0,(Math.sqrt(energy/n)-.006)*6.5)**.76);
}

export function animateVoice(job,read){
  if(!job.jaw || typeof requestAnimationFrame!=='function') return;
  let frame,level=0;
  function tick(){
    const target=read();
    level+=(target-level)*(target>level?.8:.57);
    job.jaw(level<.03?0:level);
    frame=requestAnimationFrame(tick);
  }
  job.closeJaw=()=>{cancelAnimationFrame(frame);job.jaw(0);};
  tick();
}

export function browserJaw(job,utter){
  let index=0,start=0,paused=false;
  utter.onstart=()=>{
    start=performance.now();
    animateVoice(job,()=>{
      if(paused) return 0;
      const pos=(performance.now()-start)*job.profile.rate/210;
      const ch=job.text[index+Math.floor(pos)];
      return !ch || /[\s，。！？、；：…,.!?]/.test(ch)?0:.78*Math.sin(Math.PI*(pos%1));
    });
  };
  utter.onboundary=e=>{index=e.charIndex;start=performance.now();};
  utter.onpause=()=>{paused=true;};
  utter.onresume=()=>{paused=false;start=performance.now();};
}
