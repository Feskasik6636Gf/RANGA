# IYA2D — справочник движка

Все пути от корня репозитория. Движок: `engine/`, звуки: `sfx/`, проекты: `projects/<slug>/`.

## Проект `projects/<slug>/project.js`
```js
const words=require('./words.json').words;        // тайминги слов озвучки
module.exports={
 title:'slug', fps:30,
 voice:'voice.wav',            // озвучка пользователя (любой формат), null = без голоса
 voiceOffset:0,
 words,                        // включает выравнивание склеек по словам и пословные пузыри
 cta:{name:'Канал', at:[130,-18]},       // плашка подписки: секунды; отрицательное = от конца
 music:[[95,140,'tense'],[300,330,'sad']], // ТОЛЬКО эмоциональные части (10–40% ролика)
 // captions:{words,group:4,force:true}  // нижние субтитры — по умолчанию НЕ используем
 shots:[ /* шоты по порядку */ ]
};
```
**Длительность шотов.** У каждого шота, кроме первого, ставь `w:<индекс первого слова фразы в words>` — движок сам вычислит `dur` и поставит склейку за 2 кадра до слова. Последний шот длится до конца озвучки. Без `w` задавай `dur` вручную.

## Шот
```js
{w:42, set:'hallway',               // локация или функция ()=>({C,bg,fg,spots,rim,cast,grade,amb})
 // ИЛИ полноэкранная вставка вместо локации:
 // insert:{type:'phone',mode:'chat'|'call',title:'Мама',msgs:[[0.2,'Где ты?','them'],[0.8,'Тут','me']],caller:'DEREK'}
 // insert:{type:'tv',title:'МАМА КОТОРАЯ СЛЫШИТ',ticker:'СРОЧНО: …',channel:'CHANNEL 6',live:true}
 // insert:{type:'counter',from:0,to:9658107,label:'просмотров',icon:'play'|'money',prefix:'$',dur:2}
 // insert:{type:'timeline',from:'СЕГОДНЯ',marks:[[.35,'ДЕНЬ 452','#e5262d'],[.9,'ДЕНЬ 731','#3a8af0']],span:[.35,.9],spanLabel:'279 ДНЕЙ'}
 // insert:{type:'note',lines:['ОНА НЕ ЛЮБИТ','ГРИБЫ'],cross:true}
 // insert:{type:'map',dots:60,label:'61 БУНКЕР'}
 transIn:'whip'|'flash'|'fade',      // редко! по умолчанию жёсткая склейка
 camera:{move:'push'|'pull'|'panL'|'panR'|'track'|'punch'|'hold', follow:'tema' | focus:[x,y],
         zoom:[1,1.08], pan:[[dx0,dy0],[dx1,dy1]], bgBlur:3, focusIn:true, ease:'inout'|'linear', handheld:true},
         // move без zoom: сила движения считается от длины шота; кадр никогда не выходит за край сцены
 actors:[{id:'tema', char:'tema' | {age,fig,...},
   at:[X,Z], Y:0,
   moves:[{t0:0,t1:2.4,to:[X,Z]}],
   moods:[[0,'calm'],[1.2,'shock']],
   gestures:[[0,'phone'],[1.5,'wave']],
   reacts:[[1.2,'jump'],[2,'slump']],  // jump | flinch | slump | nod | lean — реакции тела
   talk:[[0.5,2.1]],
   pose:'back'|'sit'|'floor'|'lie', poses:[[t,'sit']], prop:'phone'|'money'|'coffee'|'book', look:-4 }],
 crowd:{x:[-5,5],z:[6,12],n:20,blurFar:10,back:false},
 fgHeads:[[-3,2.4],[1,2.6,true]], fgBlur:12,
 fx:[[0.6,'zoomPunch',{target:'tema'}],[0,'alarm',{dur:2.5}]],  // ≤ 1 «громкого» эффекта на шот
 texts:[
  [t0,t1,'bubble','Реплика героя',{actor:'aya'}],          // пустой пузырь → слова в такт голосу
  [t0,t1,'thought','Мысль героя',{actor:'tema'}],          // облако + светящиеся кольца у головы
  [t0,t1,'neon','ИМЯ',{actor:'tema',color:'#ff4fa8'}],     // неон над головой, загорается по буквам
  [t0,t1,'tag','FUSE 3: DEAD',{at:[X,Y,Z]} | {actor:'id'} | {xy:[x,y]}, dx:110, dy:-90}], // подпись-указатель
  [t0,t1,'title','ГЛАВА 1',{y:220,color:'#ffd24a'}],
  [t0,t1,'label','ТЁМА',{actor:'tema'}]],
 sfx:[[1.0,'cash',0.8]],
 amb:'ambSchool'}
```
Пузыри по умолчанию синхронизированы со словами из `words` (выключить: `{sync:false}`). Звуки шагов, пузырей, мыслей, неона, вставок, переходов и плашки подписки ставятся автоматически, со стереопозицией персонажа.

## Локации (73)
**Все 73 локации построены по стандарту `detail.md`** (плоскость кадра 1–26%, цель ≤ 20%). Ночные сцены — с Млечным путём и фактурой неба; улицы — с фасадами, витринами, машинами и прохожими.

classroom, bedroom, kitchen, hallway, office, streetDay, cityNight, parkSunset, livingRoom, bathroom, teenRoomDay, garage, attic, basement, diningEvening, homeGym, cafeteria, schoolGym, library, principalOffice, nurseRoom, scienceLab, musicRoom, lockerRoom, hospitalRoom, hospitalHall, supermarket, convenience, cafeInside, restaurant, fastFood, mall, cinema, bank, policeStation, jailCell, courtroom, meetingRoom, ceoOffice, studio, concertStage, nightclub, barbershop, pharmacy, hotelLobby, airport, subway, recordStore, schoolYard, basketball, beach, forest, desert, snowStreet, rainyNight, suburbs, parkingLot, gasStation, rooftopNight, bridge, farm, mountains, playground, stadium, carnival, harbor, alley, moon, spaceStation, busStop, nightSuburb, assembly, road

Новую локацию строить на `stage.js` + `detail.js` (метры, одна перспектива) по образцу `sets3.js`…`sets7.js` и стандарту `references/detail.md`, вернуть `{C,bg,fg,spots,rim,cast,grade,amb}` и добавить в `LOC` в `director.js`.

## Персонажи
Пропорции взрослых считаются от возраста и пола (`ageBody(age,fig)` в `bean.js`): ~4.1–4.2 головы в росте, сбалансированное тело: ноги около половины роста, кисти на уровне бёдер, шея. Мужчина 1.75 м, женщина ~1.66 м; женщины — грудь, талия, бёдра; с 40 лет — морщины; с 60 — ниже рост, сутулость, голова вперёд. Масштаб в сцене по-прежнему только через `at:[X,Z]`.

### Взрослые 18–90 (`char:'c1'`..`'c66'` или по имени)
c1. Тёма (18) -> 'tema'
c2. Ая (18) -> 'aya'
c3. Макс (18) -> 'макс'
c4. Дана (19) -> 'дана'
c5. Арт (21) -> 'арт'
c6. Роза (22) -> 'роза'
c7. Гоша (23) -> 'гоша'
c8. Ева (24) -> 'ева'
c9. Рэй (25) -> 'рэй'
c10. Оля (26) -> 'оля'
c11. Пит (27) -> 'пит'
c12. Стас (28) -> 'стас'
c13. Лиза (29) -> 'лиза'
c14. Дэн (30) -> 'дэн'
c15. Вика (31) -> 'вика'
c16. Кен (32) -> 'кен'
c17. Хлоя (33) -> 'хлоя'
c18. Марк (34) -> 'марк'
c19. Тим (35) -> 'тим'
c20. Алиса (36) -> 'алиса'
c21. Игорь (37) -> 'игорь'
c22. Нина (38) -> 'нина'
c23. Борис (39) -> 'борис'
c24. Юля (40) -> 'юля'
c25. Олег (42) -> 'олег'
c26. Мама Тёмы (41) -> 'мама_темы'
c27. Папа Тёмы (43) -> 'папа_темы'
c28. Вера (45) -> 'вера'
c29. Артур (46) -> 'артур'
c30. Гена (48) -> 'гена'
c31. Елена (50) -> 'елена'
c32. Директор (52) -> 'директор'
c33. Генерал (54) -> 'генерал'
c34. Бабуля (58) -> 'бабуля'
c35. Дедуля (60) -> 'дедуля'
c36. Профессор (57) -> 'профессор'
c37. Шеф Луи (55) -> 'шеф_луи'
c38. Миллиардер (59) -> 'миллиардер'
c39. Тамара (62) -> 'тамара'
c40. Виктор (63) -> 'виктор'
c41. Галина (65) -> 'галина'
c42. Пётр (67) -> 'петр'
c43. Людмила (70) -> 'людмила'
c44. Семён (72) -> 'семен'
c45. Зоя (75) -> 'зоя'
c46. Аркадий (77) -> 'аркадий'
c47. Валентина (80) -> 'валентина'
c48. Степан (83) -> 'степан'
c49. Агата (86) -> 'агата'
c50. Прадед Иван (90) -> 'прадед_иван'
c51. Ярик (23) -> 'ярик'
c52. Влада (27) -> 'влада'
c53. Ильяс (35) -> 'ильяс'
c54. Тоня (66) -> 'тоня'
c55. Гриша (55) -> 'гриша'
c56. Милена (24) -> 'милена'
c57. Фёдор (61) -> 'федор'
c58. Софья (29) -> 'софья'
c59. Давид (52) -> 'давид'
c60. Ника (31) -> 'ника'
c61. Богдан (26) -> 'богдан'
c62. Лада (33) -> 'лада'
c63. Эмиль (47) -> 'эмиль'
c64. Рита (36) -> 'рита'
c65. Зина (72) -> 'зина'
c66. Алекс (20) -> 'алекс'

### Дети и подростки — отдельный каст для сюжетов (`k1`..`k12` или по имени)
k1. Мир (12, ребёнок) -> 'mir'
k2. Кира (13, ребёнок) -> 'kira'
k3. Бруно (11, ребёнок) -> 'bruno'
k4. Лея (10, ребёнок) -> 'leya'
k5. Тоби (15, ребёнок) -> 'tobi'
k6. Нова (16, ребёнок) -> 'nova'
k7. Зед (13, ребёнок) -> 'zed'
k8. Джей (17, ребёнок) -> 'jay'
k9. Сэм (10, ребёнок) -> 'сэм'
k10. Лили (11, ребёнок) -> 'лили'
k11. Ник (16, ребёнок) -> 'ник'
k12. Мия (15, ребёнок) -> 'мия'

Конструктор: `char:{age:18..90 (или <18 — ребёнок),fig:'boy'|'girl'|'chubby'|'muscle'|'slim',shape:'round'|'egg'|'square'|'wide'|'oval'|'chin',hair:<причёска>,hairCol:'#3a2418',outfit:<одежда>,top:'#hex',pants:'#hex',shoe:'#hex',acc:<аксессуары через +, например 'glasses+beard'>,bag:'#hex' (сумка через плечо),cane:true,pal:{shirt:'#hex',acc:'#hex',num:'7'}}`
- **Причёски/головные уборы (32):** swoop, messy, bun2, long, pony, buns, braids, spiky, beanie, cap, bald, police, hard, helmet, chef, afro, **curly, mohawk, bob, quiff, manbun, dreads, pixie, balding, bandana, fedora, beret, tophat**.
- **Одежда (27):** hoodie, hoodie2, tee, suit, varsity, overall, puffer, apron, dress, labcoat, police, hivis, army, chef, offshoulder, **shirt (рубашка), sweater (свитер), turtleneck (водолазка), coat (пальто), denim (джинсовка), jersey (майка с номером `pal:{num:'7'}`), raincoat (дождевик), tracksuit (спортивный костюм), hawaiian (гавайка), striped (тельняшка), cardigan (кардиган), scrubs (медицинская форма)**.
- **Аксессуары (17), комбинируются через `+`:** glasses, headphones, mustache, bow, **beard, goatee, stubble, sunglasses, scarf, earrings, freckles, scar, bandaid, mask, eyepatch, monocle, headband**.
- Борода оставляет открытым рот, шея и ухо не перекрываются.
Главные герои: **Тёма** (`tema`, 18, красное худи, рюкзак) и **Ая** (`aya`, 18, светлый свитер, пучок, красная заколка).

## Эмоции (18)
calm, joy, shock, angry, sad, smug, shy, tired, love, **laugh** (смех со слезами радости), **cry** (плач ручьями), **fear** (мелкие зрачки, пот, дрожащий рот), **wink** (подмигивание с языком), **disgust**, **evil** (ухмылка с зубами), **sleepy** (закрытые глаза, Z), **worry**, **wow** (блёстки в глазах).
Голова наклоняется по настроению; во время речи брови подскакивают на ударных словах и голова слегка кивает; взгляд сам «дрейфует» (саккады).

## Жесты
idle, wave, handsFace, cheer, point, phone, money, coffee, book, shrug, think, facepalm, crossed, pocket, talk, fists, **clap, salute, thumbsUp, hips, flex, pray, hug, hugOpen, wipe, blowkiss, wave2, dance, punch**.
Кисти — настоящие, с пальцами; поза кисти выбирается жестом автоматически: relax (расслабленная), fist (кулак), open (раскрытая), point (указательный палец), grip (хват предмета), thumb (большой палец вверх), flat (плоская ладонь).

## Движения тела
- `moves:[{t0,t1,to:[X,Z],run:true}]` — бег (длинный шаг, согнутые руки, наклон вперёд).
- `pose:'dance'` (или `poses:[[t,'dance']]`) — танец: покачивание бёдер, руки вверх поочерёдно, подпрыгивание.
- `reacts:[[t,'<имя>']]` — реакции тела: jump, **jumpHigh** (высокий прыжок), flinch, slump, nod, lean, **spin** (оборот), **bow** (поклон), **laughShake** (трясётся от смеха), **tremble** (дрожит от страха), **fall** (падает, `fallDir:-1` — на другой бок), **getup** (встаёт).
- `facing:[[t,-1]]` / `flip:true` — повернуться в другую сторону (быстрый разворот через ребро); `autoFace:true` — сам смотрит по направлению ходьбы.

## Эффекты (58) — `fx:[[t,'id',{target,dur}]]`
`alarm` — Тревога: красный строб 2 Гц (по умолчанию 3 с, `dur` меняет)
`flash` — Вспышка (1с)
`shake` — Тряска камеры (1с)
`zoomPunch` — Зум-удар (1с)
`shockwave` — Ударная волна (1с)
`speedLines` — Линии скорости (1.2с)
`impactStar` — Звезда удара (1с)
`whipPan` — Хлыст-переход (1с)
`dollyZoom` — Вертиго-зум (1.4с)
`slowmo` — Слоу-мо (1.4с)
`freeze` — Стоп-кадр (1.2с)
`sweat` — Капля пота (1.2с)
`anger` — Знак злости (1с)
`hearts` — Сердечки (1.4с)
`sparkles` — Блёстки (1.2с)
`question` — Знак вопроса (1с)
`exclaim` — Восклицание (1с)
`zzz` — Сон Zzz (1.6с)
`tears` — Слёзы ручьём (1.4с)
`bulb` — Лампочка-идея (1.2с)
`dizzy` — Головокружение (1.4с)
`steam` — Пар из ушей (1.2с)
`blushPulse` — Смущение (1.2с)
`gloom` — Тучка уныния (1.6с)
`moneyPop` — +$1,000 (1.2с)
`coinRain` — Дождь монет (1.6с)
`billRain` — Дождь купюр (1.8с)
`counter` — Счётчик-барабан (1.8с)
`statBar` — Растущий график (1.8с)
`priceTag` — Ценник (1.2с)
`wordSlam` — Слово-удар (1.2с)
`typewriter` — Печатная машинка (1.8с)
`stamp` — Штамп (1.2с)
`underline` — Маркер-подчёркивание (1.4с)
`glitchText` — Глитч-текст (1.2с)
`chapter` — Заставка главы (1.8с)
`notification` — Уведомление (1.4с)
`likes` — Лайки (1.6с)
`progressBar` — Прогресс-бар (1.6с)
`check` — Галочка (1с)
`cross` — Крестик (1с)
`arrowPoint` — Стрелка-указатель (1.2с)
`nameTag` — Подпись-плашка (1.4с)
`mapPin` — Метка на карте (1.4с)
`timer` — Таймер (1.8с)
`confetti` — Конфетти (1.8с)
`fireworks` — Фейерверк (1.8с)
`explosion` — Взрыв (1.4с)
`smokePuff` — Облако дыма (1.4с)
`dustRun` — Пыль от бега (1.2с)
`rain` — Дождь (1.6с)
`lightning` — Молния (1.2с)
`fire` — Огонь (1.6с)
`snowfall` — Снегопад (1.6с)
`spotlight` — Прожектор (1.4с)
`godRays` — Лучи света (1.6с)
`bubbles` — Пузыри (1.6с)
`vhsRewind` — VHS-перемотка (1.4с)


## Звуки (`sfx/`)
alert ambCrowd ambNature ambNight ambOffice ambRain ambRoom ambSchool ambStreet angry billsFlutter boing boom boomSoft bubbles cash clockTick coins counterTick cry ding dizzy drip explosion fail fire flash freeze fwBang fwLaunch glitch gloom heavenly likes loading loveChime marker notif party pinDrop pointer poof pop punch punchZoom rain rewind riser shy skid slam slowmo snore sparkle spotOn stamp steam step stepHeel success swipe thud thunder typing vertigo whip whooshCut whooshLong whooshSoft wind 

## Музыка (настроения)
upbeat, chill, tense, sad, epic, mystery, comedy, romantic — генерируется `engine/music.py`, приглушается под голос.

## 3D
`engine/hall3d.html` — пример 3D-сцены (three.js, toon-материалы, DOF, спрайты персонажей из `engine/sprites.js`). Использовать для «вау»-пролётов: рендер кадров `?shot=...&t=...`, вставлять как отдельный шот-видео (кадры → mp4 → склейка). Основной ролик — 2D-движок.

## Команды
```bash
cd engine
node render.js ../projects/<slug> --report      # отчёт качества против эталонных коридоров (без рендера)
node render.js ../projects/<slug> --events      # тайминг/звуковые события
node render.js ../projects/<slug> --qc          # контакт-листы build/qc_XX.jpg + отчёт качества
node render.js ../projects/<slug> --from 0 --to 90   # локальный рендер кусочка
python3 mix.py ../projects/<slug>                # стерео-звук → build/mix.wav
python3 transcribe.py <voice> ../projects/<slug>/words.json small ru   # тайминги слов
```
