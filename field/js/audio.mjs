const MOTIF_FREQ={door:196,wall:220,river:261.63,bed:174.61,zero:130.81,garlic:311.13,ghost:233.08,flood:146.83,cycle:293.66,prism:329.63,fresh:392,null:110,again:440,hope:523.25};

export class HopeAudio{
  constructor(button){this.button=button;this.ctx=null;this.enabled=false;button?.addEventListener("click",()=>this.toggle());this.sync();}
  async toggle(){if(!this.ctx)this.ctx=new (window.AudioContext||window.webkitAudioContext)();if(this.ctx.state==="suspended")await this.ctx.resume();this.enabled=!this.enabled;this.sync();if(this.enabled)this.tone("hope",.08);}
  sync(){if(this.button){this.button.setAttribute("aria-pressed",String(this.enabled));this.button.textContent=this.enabled?"Sound: current":"Sound: silent";}}
  tone(key="hope",gain=.035){if(!this.enabled||!this.ctx)return;const now=this.ctx.currentTime,osc=this.ctx.createOscillator(),amp=this.ctx.createGain();osc.type="sine";osc.frequency.value=MOTIF_FREQ[String(key).toLowerCase()]||246.94;amp.gain.setValueAtTime(0,now);amp.gain.linearRampToValueAtTime(gain,now+.018);amp.gain.exponentialRampToValueAtTime(.0001,now+.42);osc.connect(amp).connect(this.ctx.destination);osc.start(now);osc.stop(now+.45);}
}

