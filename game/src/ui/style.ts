import { C } from './paint';

/* All sizes are in --u: one logical pixel of the 640 x 360 picture, so menus scale with it on any screen. */
export const css = (art: { stroke: string; panel: string; paper: string }) => `
.lk{position:absolute;inset:0;container-type:size;overflow:hidden;pointer-events:none!important;color:${C.bone};user-select:none;-webkit-user-select:none}
.lk *{box-sizing:border-box}
.lk>*{--u:calc(100cqw / 640);--body:'Alegreya Sans',system-ui,sans-serif;--disp:'Rakkas',Georgia,serif;--mono:'IBM Plex Mono',ui-monospace,monospace;--k:1;font:500 calc(var(--u)*13*var(--k))/1.3 var(--body)}
.lk .guru{--body:'Baloo Paaji 2','Noto Sans Gurmukhi','Gurmukhi MN','Raavi',sans-serif;--disp:var(--body);--k:.92}
.lk .guru .big,.lk .guru h2{font-weight:800}
.lk .arab{--body:'Noto Nastaliq Urdu','Noto Naskh Arabic',serif;--disp:var(--body);--k:.8;line-height:2}
.lk .scr{position:absolute;inset:0;pointer-events:auto;animation:lk-in .22s ease-out}
.lk .scr:focus,.lk .row:focus{outline:none}
@keyframes lk-in{from{opacity:0}}
.lk canvas.art{position:absolute;inset:0;width:100%;height:100%;display:block}
.lk h2{font:400 calc(var(--u)*34*var(--k))/1.05 var(--disp);margin:0;color:${C.sarson};text-shadow:calc(var(--u)*1) calc(var(--u)*1) 0 #6d0d0a,calc(var(--u)*2.4) calc(var(--u)*2.4) 0 ${C.ink}}
.lk .arab h2{line-height:1.9}

/* one list, used everywhere: the chosen row lies on a stroke of red */
.lk .list{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
.lk .row{position:relative;display:flex;align-items:center;justify-content:space-between;gap:calc(var(--u)*12);min-height:calc(var(--u)*24);padding:0 calc(var(--u)*18);cursor:pointer;font-weight:700;isolation:isolate}
.lk .row::before{content:'';position:absolute;inset:calc(var(--u)*-1.5) calc(var(--u)*-4);background:${art.stroke} center/100% 100% no-repeat;opacity:0;transform:scaleX(.6);transform-origin:left;transition:transform .13s ease-out,opacity .08s;z-index:-1}
.lk [dir=rtl] .row::before,.lk [dir=rtl].row::before{transform-origin:right}
.lk .row.sel{color:#fff6de}
.lk .row.sel::before{opacity:1;transform:none}
.lk .row .mark{position:absolute;inset-inline-start:calc(var(--u)*5);width:calc(var(--u)*6);height:calc(var(--u)*7);background:${C.sarson};clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);opacity:0}
.lk .row.sel .mark{opacity:1}
.lk .row.sub{margin-top:calc(var(--u)*5)}
.lk .val{display:flex;align-items:center;gap:calc(var(--u)*7);font-weight:500;white-space:nowrap}
.lk .val .arr{font-family:var(--mono);opacity:.55;padding:0 calc(var(--u)*3)}
.lk .row.sel .val .arr{opacity:1;color:${C.sarson}}
.lk .val output{font:500 calc(var(--u)*11)/1 var(--mono);min-width:calc(var(--u)*32);text-align:end}
.lk .val .word{min-width:calc(var(--u)*58);text-align:center}
.lk .track{position:relative;width:calc(var(--u)*110);height:calc(var(--u)*14);direction:ltr;touch-action:none}
.lk .track::before{content:'';position:absolute;inset:calc(var(--u)*6) 0;background:rgba(185,167,140,.5)}
.lk .track i{position:absolute;left:0;top:calc(var(--u)*4);height:calc(var(--u)*6);background:${C.bone};clip-path:polygon(0 20%,100% 0,calc(100% - var(--u)*2) 100%,0 80%)}
.lk .track b{position:absolute;top:0;width:calc(var(--u)*5);margin-left:calc(var(--u)*-2.5);height:100%;background:${C.sarson};border:calc(var(--u)*1) solid ${C.ink}}
.lk .track s{position:absolute;top:calc(var(--u)*2.5);width:calc(var(--u)*1);height:calc(var(--u)*9);background:${C.dust}}
.lk .row.grab .track b{background:#fff;box-shadow:0 0 0 calc(var(--u)*1.5) ${C.sarson}}

.lk .hints{position:absolute;display:flex;gap:calc(var(--u)*14);font-size:calc(var(--u)*10.5*var(--k));color:${C.dust};white-space:nowrap}
.lk .hints span{display:flex;align-items:center;gap:calc(var(--u)*5)}
.lk .g{display:inline-flex;align-items:center;justify-content:center;direction:ltr;font:500 .82em/1 var(--mono);min-width:1.75em;height:1.7em;padding:0 .45em;background:${C.bone};color:${C.ink};border-radius:.25em;box-shadow:0 .16em 0 #8d7a5c;vertical-align:middle}
.lk .g.round{border-radius:50%;padding:0;box-shadow:none}
.lk .g.wide{border-radius:.8em;box-shadow:none}

/* censor card */
.lk .censor{background:#070504;display:grid;place-items:center}
.lk .cert{position:relative;width:calc(var(--u)*420);height:calc(var(--u)*306);background:${art.paper} center/100% 100%;color:#2a1a10;padding:calc(var(--u)*22) calc(var(--u)*34);animation:lk-weave 2.4s steps(6) infinite}
.lk .cert::before{content:'';position:absolute;inset:calc(var(--u)*11);border:calc(var(--u)*2) solid #2a1a10;outline:calc(var(--u)*.7) solid #2a1a10;outline-offset:calc(var(--u)*-4.5);pointer-events:none}
@keyframes lk-weave{0%{transform:none}30%{transform:translate(.1%,.25%)}60%{transform:translate(-.12%,-.15%)}80%{transform:translate(.05%,.1%)}}
.lk .cert .head{text-align:center;font:400 calc(var(--u)*20*var(--k))/1.2 var(--disp);margin-top:calc(var(--u)*6)}
.lk .cert .big{text-align:center;font:400 calc(var(--u)*52*var(--k))/1 var(--disp);color:#a3140f;margin:calc(var(--u)*4) 0 calc(var(--u)*7)}
.lk .cert .other{display:block;text-align:center;font:500 calc(var(--u)*16)/1.7 'Noto Nastaliq Urdu',serif;margin-top:calc(var(--u)*-6)}
.lk .cert dl{display:grid;grid-template-columns:auto 1fr;gap:calc(var(--u)*5) calc(var(--u)*14);margin:0;font-size:calc(var(--u)*12*var(--k))}
.lk .cert dt{color:#7a5a3a}
.lk .cert dd{margin:0;font-weight:700;border-bottom:calc(var(--u)*.6) dotted #7a5a3a}
.lk .cert p{margin:calc(var(--u)*12) 0 0;font-size:calc(var(--u)*11.5*var(--k));max-width:calc(var(--u)*250)}
.lk .cert p b{display:block;font-size:1.1em}
.lk .stamp{position:absolute;inset-inline-end:calc(var(--u)*34);bottom:calc(var(--u)*30);width:calc(var(--u)*84);height:calc(var(--u)*84);border-radius:50%;border:calc(var(--u)*3) solid ${C.mor};color:${C.mor};display:grid;place-items:center;text-align:center;font:400 calc(var(--u)*18*var(--k))/1 var(--disp);transform:rotate(-14deg);opacity:.86;mix-blend-mode:multiply}
.lk .stamp::before{content:'';position:absolute;inset:calc(var(--u)*4);border-radius:50%;border:calc(var(--u)*1) solid ${C.mor}}
.lk .stamp small{display:block;font:500 calc(var(--u)*9)/1.4 var(--mono)}
.lk .censor .any{position:absolute;bottom:calc(var(--u)*7);width:100%;text-align:center;font-size:calc(var(--u)*11.5*var(--k));line-height:1.3;color:${C.dust};animation:lk-blink 1.6s steps(2,jump-none) infinite}
@keyframes lk-blink{0%{opacity:1}100%{opacity:.45}}

/* title poster */
.lk .title .menu{position:absolute;inset-inline-end:calc(var(--u)*34);right:calc(var(--u)*34);left:auto;top:calc(var(--u)*206);width:calc(var(--u)*226)}
.lk .title .menu .row{font:400 calc(var(--u)*19*var(--k))/1.2 var(--disp);min-height:calc(var(--u)*29);text-shadow:0 0 calc(var(--u)*3) ${C.ink},0 calc(var(--u)*1.4) 0 ${C.ink}}
.lk .title .menu .row::after{content:'';position:absolute;inset:0 calc(var(--u)*2);background:rgba(14,10,8,.62);clip-path:polygon(0 8%,99% 0,100% 92%,1% 100%);z-index:-2}
.lk .note{font-size:calc(var(--u)*10.5*var(--k));font-weight:500;line-height:1.25;color:${C.dust};padding:0 calc(var(--u)*18) calc(var(--u)*3)}
.lk .arab .note{line-height:1.8}
.lk .title .menu .note{color:${C.bone};background:rgba(14,10,8,.62);margin:0 calc(var(--u)*2) calc(var(--u)*2);padding-block:calc(var(--u)*1.5) calc(var(--u)*2.5)}
.lk .title .menu .val{font:500 calc(var(--u)*13*var(--k))/1.2 var(--body);gap:0;margin-inline-end:calc(var(--u)*-12)}
.lk .title .menu .val .word{min-width:calc(var(--u)*42)}
.lk .title .menu .val .arr{padding:calc(var(--u)*5) calc(var(--u)*7)}
.lk .title .hints{right:calc(var(--u)*40);bottom:calc(var(--u)*20);color:${C.bone};text-shadow:0 0 calc(var(--u)*3) ${C.ink},0 0 calc(var(--u)*2) ${C.ink}}
.lk .title .tally{position:absolute;left:calc(var(--u)*22);bottom:calc(var(--u)*18);font-size:calc(var(--u)*12*var(--k));font-weight:700;text-shadow:0 0 calc(var(--u)*3) ${C.ink},0 0 calc(var(--u)*2) ${C.ink}}

/* pause, options and controls: one painted board over the picture */
.lk .veil{background:linear-gradient(90deg,rgba(14,10,8,.72),rgba(14,10,8,.38) 60%,rgba(14,10,8,.55))}
.lk .title .veil{position:absolute;inset:0;background:rgba(14,6,4,.72)}
.lk .board{position:absolute;left:calc(var(--u)*34);top:50%;transform:translateY(-50%);width:calc(var(--u)*300);padding:calc(var(--u)*24) calc(var(--u)*26) calc(var(--u)*22);background:${art.panel} center/100% 100%}
.lk .board h2{margin:0 0 calc(var(--u)*10);transform:rotate(-1.4deg)}
.lk .board.wide{left:50%;transform:translate(-50%,-50%);width:calc(var(--u)*430);padding:calc(var(--u)*17) calc(var(--u)*34) calc(var(--u)*16)}
.lk .board.wide h2{font-size:calc(var(--u)*25*var(--k));margin-bottom:calc(var(--u)*4)}
.lk .board.wide .row{min-height:calc(var(--u)*21.5)}
.lk .board.long{padding:calc(var(--u)*13) calc(var(--u)*34) calc(var(--u)*12)}
.lk .board.long .row{min-height:calc(var(--u)*19.8)}
.lk .arab .board.long .row{line-height:1.6}
.lk .arab .board.long h2{line-height:1.5}
.lk .board .row.sub{margin-top:calc(var(--u)*4)}
.lk .veil>.hints{left:0;right:0;justify-content:center;bottom:calc(var(--u)*6);text-shadow:0 0 calc(var(--u)*3) ${C.ink}}
.lk .board.tall{width:calc(var(--u)*590);padding:calc(var(--u)*17) calc(var(--u)*40) calc(var(--u)*16)}
.lk .slide .g{background:#2a1a10;color:#f0e6d2;box-shadow:0 .16em 0 #7a5a3a;margin:0 .15em}
.lk .slide .g.round,.lk .slide .g.wide{box-shadow:none}
.lk .verbs{display:grid;grid-template-columns:auto auto 1fr;gap:calc(var(--u)*4) calc(var(--u)*11);align-items:center;margin:0 calc(var(--u)*8) calc(var(--u)*5);font-size:calc(var(--u)*12*var(--k));line-height:1.2}
.lk .arab .verbs{line-height:1.75;row-gap:0}
.lk .verbs .g{justify-self:start}
.lk .verbs b{font:400 1.2em/1.2 var(--disp);color:${C.sarson};white-space:nowrap}
.lk .verbs .sep{grid-column:1/-1;border-top:calc(var(--u)*1) solid rgba(185,167,140,.45);margin:calc(var(--u)*1) 0}
.lk .verbs .m{grid-column:1/3}

/* the interval card */
.lk .result{background:linear-gradient(90deg,rgba(14,10,8,.1),rgba(14,10,8,.45))}
.lk .slide{position:absolute;right:calc(var(--u)*30);top:50%;transform:translateY(-50%) rotate(.6deg);width:calc(var(--u)*322);min-height:calc(var(--u)*292);background:${art.paper} center/100% 100%;color:#2a1a10;padding:calc(var(--u)*20) calc(var(--u)*26) calc(var(--u)*18);display:flex;flex-direction:column}
.lk .slide::before{content:'';position:absolute;inset:calc(var(--u)*8);border:calc(var(--u)*2.4) solid #a3140f;pointer-events:none}
.lk .slide .int{align-self:center;background:#a3140f;color:${C.bone};font:400 calc(var(--u)*13*var(--k))/1.5 var(--disp);letter-spacing:.3em;padding:0 calc(var(--u)*10) 0 calc(var(--u)*13);margin-top:calc(var(--u)*-15);position:relative}
.lk .arab .slide .int,.lk .arab.slide .int,.lk .guru .int{letter-spacing:0}
.lk .slide h2{color:#a3140f;text-shadow:calc(var(--u)*1.2) calc(var(--u)*1.2) 0 ${C.sarson};font-size:calc(var(--u)*33*var(--k));text-align:center;margin:calc(var(--u)*7) 0 calc(var(--u)*5)}
.lk .slide .why{font-size:calc(var(--u)*14*var(--k));line-height:1.3;margin:0 calc(var(--u)*4) calc(var(--u)*9);text-align:center;text-wrap:balance}
.lk .arab .slide .why{line-height:2}
.lk .stats{display:grid;grid-template-columns:repeat(5,1fr);margin:0 0 calc(var(--u)*8);border-block:calc(var(--u)*1) solid #7a5a3a;text-align:center}
.lk .stats div{padding:calc(var(--u)*4) calc(var(--u)*1);font-size:calc(var(--u)*9.6*var(--k));line-height:1.1;color:#5a3c22}
.lk .arab .stats div{line-height:1.7}
.lk .stats b{display:block;font:500 calc(var(--u)*15)/1.2 var(--mono);color:#2a1a10}
.lk .slide .offer{margin:calc(var(--u)*-4) 0 calc(var(--u)*7);text-align:center;font-weight:700;color:#a3140f;font-size:calc(var(--u)*13*var(--k));line-height:1.3}
.lk .arab .slide .offer,.lk .arab .slide .tally{line-height:1.8}
.lk .slide .tally{text-align:center;font-weight:700;font-size:calc(var(--u)*12*var(--k));margin-bottom:calc(var(--u)*5)}
.lk .slide .row{color:#2a1a10}
.lk .slide .row.sel{color:#fff6de}

/* photograph */
.lk .photo .tip{position:absolute;right:calc(var(--u)*12);bottom:calc(var(--u)*10);font-size:calc(var(--u)*10.5*var(--k));display:flex;gap:calc(var(--u)*5);align-items:center;background:rgba(14,10,8,.7);padding:calc(var(--u)*3) calc(var(--u)*7);animation:lk-gone 2.6s .4s forwards}
@keyframes lk-gone{0%,60%{opacity:1}100%{opacity:0;visibility:hidden}}

/* subtitles */
.lk .subs{position:absolute;left:10%;right:10%;bottom:calc(var(--u)*9);text-align:center;font-size:calc(var(--u)*15*var(--k));line-height:1.3;font-weight:500;text-shadow:0 0 calc(var(--u)*3) ${C.ink},0 calc(var(--u)*1) calc(var(--u)*2) ${C.ink};opacity:0;transition:opacity .12s}
.lk .subs.on{opacity:1}
.lk .subs.up{bottom:calc(var(--u)*32)}
.lk .subs span{display:inline-block;background:rgba(14,10,8,.68);padding:calc(var(--u)*2) calc(var(--u)*10);text-wrap:balance}
.lk .subs b{color:${C.sarson};margin-inline-end:.5em}
.lk .subs.arab{line-height:2}
.lk .boot{display:grid;place-items:center;font:400 calc(var(--u)*16*var(--k))/1.4 var(--disp);color:${C.dust}}

/* feel lab: a workbench, not part of the film */
.lk .lab{position:absolute;top:calc(var(--u)*40);right:calc(var(--u)*8);bottom:calc(var(--u)*30);width:max(calc(var(--u)*176),250px);pointer-events:auto;background:rgba(14,10,8,.86);display:flex;flex-direction:column;font:500 max(calc(var(--u)*5.6),11px)/1.3 var(--mono);user-select:none}
.lk .lab .read{padding:.6em .7em;border-bottom:1px solid #3b2f26;white-space:pre}
.lk .lab canvas{display:block;width:100%;height:2.6em;margin-top:.4em;image-rendering:pixelated}
.lk .lab .bar{display:flex;gap:.5em;padding:.5em .7em;border-bottom:1px solid #3b2f26}
.lk .lab .body{overflow-y:auto;flex:1;scrollbar-width:thin;scrollbar-color:${C.dust} transparent;overscroll-behavior:contain}
.lk .lab button{font:inherit;color:${C.sarson};background:none;border:1px solid #6b5a42;padding:.15em .6em;cursor:pointer}
.lk .lab button:hover,.lk .lab button:focus-visible{border-color:${C.sarson};outline:none}
.lk .lab summary{display:flex;justify-content:space-between;align-items:center;cursor:pointer;padding:.45em .7em;color:${C.bone};background:#1f1915;position:sticky;top:0;z-index:1}
.lk .lab summary::marker{content:''}
.lk .lab summary::before{content:'+';width:1.2em;color:${C.dust}}
.lk .lab details[open] summary::before{content:'-'}
.lk .lab summary span{flex:1}
.lk .lab summary.now{color:${C.sarson};box-shadow:inset .3em 0 0 ${C.sarson}}
.lk .lab label{display:grid;grid-template-columns:1fr 5.4em 4em;gap:.5em;align-items:center;padding:.2em .7em;color:${C.dust}}
.lk .lab label.mod{color:${C.sarson}}
.lk .lab label span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lk .lab label output{text-align:right;color:${C.bone}}
.lk .lab input{width:100%;min-width:0;margin:0;accent-color:${C.sarson};height:1.2em}
/* ---- touch. The layer covers the window, not the 16:9 picture: see index.ts. Rows are at least a thumb high. */
.lk.touch{position:absolute;inset:0;z-index:2}
.lk.touch>*{--u:min(calc(100cqw / 640),calc(100cqh / 360));--row:max(calc(var(--u)*24),min(44px,12cqh))}
.lk.touch.tall>*{--u:min(calc(100cqw / 360),calc(100cqh / 560));--row:max(calc(var(--u)*24),46px)}
.lk.touch .row{min-height:var(--row)!important;touch-action:manipulation}
.lk.touch .row:active::before{opacity:1;transform:none}
.lk.touch .scr{touch-action:none}
.lk.touch .board,.lk.touch .slide,.lk.touch .cert{touch-action:pan-y}
.lk.touch .val .arr{font-size:1.5em;min-width:max(36px,1.4em);height:var(--row);display:grid;place-items:center;padding:0 0 .22em!important;line-height:1;opacity:1;color:${C.sarson}}
.lk.touch:not(.tall) .title .menu .row>span:nth-child(2),.lk.touch .board.main .row>span:nth-child(2){white-space:nowrap}
.lk.touch .title .menu .row,.lk.touch .board.main .row{gap:calc(var(--u)*4)}
.lk.touch .board.main .val{gap:0}
.lk.touch .board.main .val .word{min-width:calc(var(--u)*34)}
.lk.touch .slide .val .arr{color:inherit}
.lk.touch .track{height:var(--row);touch-action:pan-y}
.lk.touch .track::before{inset:calc(50% - var(--u)*1) 0}
.lk.touch .track i{top:calc(50% - var(--u)*3)}
.lk.touch .track s{top:calc(50% - var(--u)*4.5)}
.lk.touch .track b{top:calc(50% - var(--u)*10);height:calc(var(--u)*20);width:calc(var(--u)*9);margin-left:calc(var(--u)*-4.5)}
.lk .g.touch{gap:.15em;min-width:0;height:1.9em;padding:0 .5em 0 .25em;font:700 .95em/1 var(--body);border-radius:48% 52% 50% 50%/56% 48% 52% 44%;border-radius:.7em .9em .75em .95em;box-shadow:0 0 0 .13em ${C.ink}!important}
.lk .g.touch svg{width:1.65em;height:1.65em;flex:none}
.lk .arab .g.touch{line-height:1.7}
.lk .verbs .g.touch{padding:0 .3em}

.lk.touch .board,.lk.touch .board.wide{left:50%;top:50%;transform:translate(-50%,-50%);max-height:calc(100% - 12px);max-width:calc(100% - 16px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
.lk.touch .board::-webkit-scrollbar,.lk.touch .slide::-webkit-scrollbar{display:none}
.lk.touch .board.long,.lk.touch .board.tall{padding-bottom:0}
.lk.touch .board.long .row.sub,.lk.touch .board.tall .row:last-child{position:sticky;bottom:0;margin-top:0;z-index:1;background:linear-gradient(transparent,${C.kohl} 30%);padding-block:10px 8px;box-sizing:content-box}
.lk.touch .board.tall .list{display:contents}
.lk.touch:not(.tall) .board.main{width:calc(var(--u)*470)}
.lk.touch:not(.tall) .board.main .list{display:grid;grid-template-columns:1fr 1fr;column-gap:calc(var(--u)*14)}
.lk.touch:not(.tall) .board.main .row.sub{margin-top:0}
.lk.touch:not(.tall) .title .art{width:calc(var(--u)*640);height:calc(var(--u)*360);inset:50% auto auto 50%;transform:translate(-50%,-50%)}
.lk.touch:not(.tall) .title .menu{left:calc(50% + var(--u)*52);right:auto;top:calc(50% + var(--u)*17);width:calc(var(--u)*250)}
.lk.touch:not(.tall) .title .tally{left:calc(50% - var(--u)*298);bottom:calc(50% - var(--u)*162)}
.lk.touch .title{background:${C.ink}}
.lk.touch:not(.tall) .slide{width:calc(var(--u)*400);min-height:0;max-height:calc(100% - 8px);right:max(calc(50% - var(--u)*300),env(safe-area-inset-right))}
.lk.touch:not(.tall) .slide .list{display:grid;grid-template-columns:1fr 1fr}
.lk.touch .photo .tip{right:50%;transform:translateX(50%);bottom:calc(var(--u)*16 + env(safe-area-inset-bottom));white-space:nowrap}

.lk.touch.tall .title{background:linear-gradient(#8f110d,#4a0d0a 45%,${C.ink})}
.lk.touch.tall .title .art{width:100%;height:auto;inset:env(safe-area-inset-top) 0 auto;margin-top:0}
.lk.touch.tall .title .menu{left:calc(var(--u)*18);right:calc(var(--u)*18);width:auto;top:calc(56.25cqw + var(--u)*26 + env(safe-area-inset-top))}
.lk.touch.tall .title .menu .row{--row:max(calc(var(--u)*50),54px);font-size:calc(var(--u)*25*var(--k))}
.lk.touch.tall .title .menu .val{font-size:calc(var(--u)*17*var(--k))}
.lk.touch.tall .title .menu .note{font-size:calc(var(--u)*13*var(--k))}
.lk.touch.tall .title .tally{left:0;right:0;text-align:center;bottom:calc(var(--u)*18 + env(safe-area-inset-bottom))}
.lk.touch.tall .board,.lk.touch.tall .board.wide{width:calc(var(--u)*344);padding-inline:calc(var(--u)*16);max-height:calc(100% - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom))}
.lk.touch.tall .row{padding-inline:calc(var(--u)*16);font-size:calc(var(--u)*15*var(--k))}
.lk.touch.tall .verbs{grid-template-columns:auto 1fr;gap:calc(var(--u)*2) calc(var(--u)*11);font-size:calc(var(--u)*13*var(--k))}
.lk.touch.tall .verbs .g{grid-row:span 2;font-size:1.15em}
.lk.touch.tall .verbs span:not(.g){margin-bottom:calc(var(--u)*6)}
.lk.touch.tall .verbs .m,.lk.touch.tall .verbs .m+span{grid-column:1/-1}
.lk.touch.tall .slide{left:50%;right:auto;width:calc(var(--u)*340);min-height:0;max-height:calc(100% - 24px);top:calc(50% + 14cqw);transform:translate(-50%,-50%) rotate(.6deg)}
.lk.touch.tall .cert{width:calc(var(--u)*336);height:auto;padding:calc(var(--u)*34) calc(var(--u)*32) calc(var(--u)*34)}
.lk.touch.tall .cert .big{font-size:calc(var(--u)*60*var(--k))}
.lk.touch.tall .cert p{max-width:none;font-size:calc(var(--u)*13*var(--k))}
.lk.touch.tall .stamp{position:relative;inset:auto;margin:calc(var(--u)*16) auto 0}
.lk.touch.tall .censor .any{bottom:calc(var(--u)*34 + env(safe-area-inset-bottom));font-size:calc(var(--u)*16*var(--k))}
.lk.touch .censor .any{color:${C.sarson}}
.lk.touch .subs{z-index:1}
.lk.touch.tall .subs{text-align:start}

/* the controls themselves. Translucent over the picture, solid where they have the ground to themselves. */
.lk-touch{position:absolute;inset:0;z-index:1;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;--body:'Alegreya Sans',system-ui,sans-serif}
.lk-touch[hidden]{display:none}
.lk-touch.arab{--body:'Noto Nastaliq Urdu','Noto Naskh Arabic',serif}
.lk-touch.guru{--body:'Baloo Paaji 2','Noto Sans Gurmukhi','Gurmukhi MN','Raavi',sans-serif}
.lk-touch *{pointer-events:none}
.lk-touch .safe{position:absolute;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.lk-touch .zone,.lk-touch .btn,.lk-touch .pad{position:absolute}
.lk-touch .btn{opacity:.74;transition:transform .07s,opacity .07s}
.lk-touch .btn svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.lk-touch .btn span{position:absolute;left:-10%;right:-10%;bottom:9%;text-align:center;white-space:nowrap;font:700 max(12px,calc(var(--d)*.2))/1 var(--body);color:${C.bone};text-shadow:0 0 2px ${C.ink},0 0 3px ${C.ink},1px 1px 0 ${C.ink},-1px 1px 0 ${C.ink},1px -1px 0 ${C.ink},-1px -1px 0 ${C.ink}}
.lk-touch.arab .btn span{font-size:max(10px,calc(var(--d)*.17));line-height:1.6;bottom:2%}
.lk-touch .btn.on{opacity:1;transform:scale(.92);filter:brightness(1.18) drop-shadow(0 0 0 ${C.sarson}) drop-shadow(0 0 7px ${C.sarson})}
.lk-touch .btn.off{opacity:.36;filter:saturate(.25)}
.lk-touch .btn.cue,.lk-touch .pad.cue .r{animation:lk-cue .7s ease-in-out infinite alternate}
@keyframes lk-cue{from{opacity:.85;transform:scale(1)}to{opacity:1;transform:scale(1.12);filter:brightness(1.15) drop-shadow(0 0 9px ${C.sarson})}}
.lk-touch .pad{opacity:.8}
.lk-touch .pad svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.lk-touch .band{fill:${C.ink};fill-opacity:.62;stroke:${C.bone};stroke-opacity:.8;stroke-width:3;vector-effect:non-scaling-stroke}
.lk-touch .dry{fill:none;stroke:${C.bone};stroke-opacity:.22;stroke-width:2;vector-effect:non-scaling-stroke}
.lk-touch .pad b{position:absolute;top:28%;height:44%;width:13%;background:${C.sarson};opacity:.75}
.lk-touch .pad .l{left:8%;clip-path:polygon(0 50%,100% 0,82% 50%,100% 100%)}
.lk-touch .pad .r{right:8%;clip-path:polygon(100% 50%,0 0,18% 50%,0 100%)}
.lk-touch .pad.gol .l,.lk-touch .pad.gor .r{opacity:1;background:#ffe27a;transform:scale(1.25)}
.lk-touch .nub{position:absolute;top:50%;left:calc(50% + clamp(-1,var(--nub,0),1)*36%);width:30%;aspect-ratio:1;transform:translate(-50%,-50%);background:${C.lal};border:3px solid ${C.ink};box-shadow:inset 0 0 0 2px ${C.sarson};border-radius:52% 48% 46% 54%/50% 46% 54% 50%}
.lk-touch .pad.gol,.lk-touch .pad.gor{opacity:1}
.lk-touch.below{background:linear-gradient(transparent var(--foot),#4a1a10 var(--foot),#1d0d09 calc(var(--foot) + 45%),${C.ink})}
.lk-touch.below .btn:not(.off),.lk-touch.below .pad{opacity:1}
.lk-touch.below .band{fill:#2a1a10;fill-opacity:1}
@media (prefers-reduced-motion:reduce){.lk .cert,.lk .censor .any,.lk-touch .cue,.lk-touch .cue .r{animation:none}}
`;
