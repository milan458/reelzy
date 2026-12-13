# Assets made for the kit

Every asset here was made for reelzy from nothing (no samples, no outside
recordings) and is released under CC0. Remake any of them with the commands
below; `ffmpeg` must be on PATH.

## Sounds (`video/public/sounds/`)

Mono, 48 kHz, 16-bit WAV, peak normalised to -1 dBFS. The template applies the
look sheet levels (whoosh -12 dB, pop -16 dB) on top.

### whoosh.wav (0.45 s)

Pink noise, high-passed at 180 Hz, through a band-pass (Q 1.4) whose centre
sweeps from 350 Hz to 2800 Hz on a log curve in 25 steps, with a 0.22 s
quarter-sine fade in and a 0.23 s exponential fade out. Noise seed 7.

```bash
cmds=""; n=24; for i in $(seq 0 $n); do t=$(awk "BEGIN{printf \"%.4f\", 0.45*$i/$n}"); f=$(awk "BEGIN{printf \"%d\", 350*exp(log(2800/350)*$i/$n)}"); cmds="$cmds$t bandpass@bp f $f;"; done
ffmpeg -y -f lavfi -i "anoisesrc=color=pink:duration=0.45:sample_rate=48000:amplitude=1:seed=7" -af "highpass=f=180,asendcmd=c='$cmds',bandpass@bp=f=350:width_type=q:w=1.4,afade=t=in:d=0.22:curve=qsin,afade=t=out:st=0.22:d=0.23:curve=exp" -ac 1 whoosh-raw.wav
```

### pop.wav (0.09 s)

A sine whose pitch falls from 900 Hz to 300 Hz (exponential, rate 30/s) with
an exponential decay (rate 45/s) and a 2 ms fade in against clicks.

```bash
ffmpeg -y -f lavfi -i "aevalsrc=exprs='sin(2*PI*(300*t+20*(1-exp(-30*t))))*exp(-45*t)':d=0.09:s=48000" -af "afade=t=in:d=0.002" -ac 1 pop-raw.wav
```

### Normalising

Read the peak with `ffmpeg -i <raw>.wav -af astats -f null -` ("Peak level
dB"), then apply `volume=<-1 minus that peak>dB` and write `pcm_s16le`.
