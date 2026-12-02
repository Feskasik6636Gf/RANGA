# Схема script.json (то, что пишет режиссёр)
```json
{
 "meta": {"title":"...", "accent":"#ffd23f", "seed": 7, "letterbox": 0, "lang":"ru"},
 "concept": {"idea":"...", "mood":"calm|tense|upbeat|dark|wonder", "opening":"hud_counter|cold_open_closeup|whip_reveal|question_card|...", "metaphors":["часы тают","дорога вниз", "..."]},
 "keywords": ["слово1","слово2"],
 "cast": { "mia": {"base":"woman","body":"#f0b0a0","hair":{"style":"bob","color":"#1b1412"},"accessories":["glasses_round"]},
           "leo": {"base":"man"} },
 "scenes": [ {
   "id":"s01", "start":0.0, "end":3.2,
   "location": {"type":"room","mood":"noir","seed":3},
   "camera": {"move":"push_in","amount":0.15,"ease":"inout","follow":"mia","hand":0.35,"dof":0},
   "cast": [ {"char":"mia","x":0.35,"depth":0.55,"scale":1,"glow":true,
              "beats":[{"t":0,"emotion":"neutral","action":"idle","yaw":0.3,"look":"cam"},{"t":1.2,"action":"surprise"}],
              "talk":[[0.2,2.9]] } ],
   "props": [{"type":"clock","x":1200,"y":600,"scale":1,"at":0.5,"dur":2}],
   "overlays": [{"type":"counter","at":0.2,"dur":2.8,"from":0,"to":100,"attach":"mia","prefix":"","suffix":"%","color":"#ffd23f"}],
   "fx": [{"type":"particles","kind":"dust"},{"type":"shake","at":1.0,"dur":0.4,"amp":12}],
   "transition": {"type":"whip","frames":10,"dir":1},
   "grade": {"sat":1.08,"contrast":1.04,"bright":1},
   "note":"режиссёрская заметка (не рисуется)"
 } ]
}
```
- `start/end` — секунды в общей озвучке. Beats — время относительно начала СЦЕНЫ. `x` — доля ширины (0..1), `depth` 0 (дальше) … 1 (ближе).
- `location.type`: room, kitchen, classroom, corridor, street, park, office, stage, space, tech, rooftop, cafe, bedroom, void. `mood` = палитра: noir, night, dusk, neon, warm_day, cool_day, mint, school, mono.
- `camera.move`: push_in, push_in_fast, pull_out, pan_l, pan_r, tilt_up, tilt_down, orbit, whip_l, whip_r, crane_down, drift, static; `follow` — id героя.
- Эмоции: neutral joy excited sad angry surprise fear doubt tired irony embarrassed thinking smug disgust love determined.
- Действия: idle walk run sit sit_lean think surprise scared argue show point laugh shout nod shake wave shrug facepalm cheer clap cross_arms hands_hips lean_in turn_away slump cry jump bow hold_phone tremble dance sleep hide_face.
- Руки (armR/armL): down relaxed out show point up wave chest chin face hips cross shrug guard fistup reach behind hold. `look`: cam left right up down upleft upright downleft downright или [x,y]. `yaw`: −1…1 (профиль…профиль), 1.8 — спиной.
- Путь: `"path":[{"t":0,"x":0.2,"depth":0.5},{"t":2,"x":0.7,"depth":0.6,"ease":"soft"}]` + `action:"walk"`.
- Props: phone heart qmark exclam bulb trophy money door box sign tv laptop clock key letter (`text`, `color`, `layer:'front'`).
- Overlays: counter (from,to,prefix,suffix,attach,dx,dy,color), bigtext (text,color,size,y), card (title,value,sub), chart (kind line|bar, data), bubble (text, attach), note (text), meter (from,to,label,color), stamp (text,color,rot), phone, timer, pointer, label (text, attach). Каждый: at, dur.
- FX: particles (kind dust|snow|rain|confetti|hearts|sparks|stars, count, color), rays, speedlines, flash (peak ≤0.8), shake (amp ≤14), mono_world.
- Переходы: cut (по умолчанию), fade, slide, push, whip, iris, wipe, zoom, flash, blink (`frames` 6–14, `dir` ±1).
