// Демо IYA2D: склейки по словам (w), разные движения камеры, пузыри в такт, мысль, неон, подпись, вставки, реакции, строб, плашка подписки.
// Тайминги слов здесь синтетические; в настоящем проекте: const words=require('./words.json').words; (озвучка — voice.<ext>)
const txt='А что если все видели бы в кого ты влюблён . Над головой Тёмы вдруг загорелось её имя . Он подумал что это просто сон . Но мама уже всё прочитала на кухне . Девять миллионов человек посмотрели это за ночь . Потом в подвале сломался старый генератор . Мама написала ему и спросила где он . Затем об этом заговорили в новостях страны . Двести семьдесят девять дней всё менялось . На записке она написала что не любит грибы . Теперь об этом знают в шестидесяти одном городе . Подпишись чтобы не пропустить продолжение';
let t=.3;const words=txt.split(' ').map(w=>{if(w==='.'){t+=.3;return null;}const d=.1+w.length*.03;const o={word:w,start:+t.toFixed(2),end:+(t+d).toFixed(2)};t+=d+.05;return o;}).filter(Boolean);
const wi=s=>{const i=words.findIndex(w=>w.word===s);if(i<0)throw new Error('нет слова '+s);return i;};
module.exports={title:'demo',fps:30,voice:null,words,
 cta:{name:'IYA2D',at:[20]},
 music:[[14,20,'tense']],
 shots:[
  {set:'hallway',camera:{move:'push',follow:'tema'},actors:[{id:'tema',char:'tema',at:[-.6,5],talk:[[0,2]]},{id:'aya',char:'aya',at:[1.2,5.4],moods:[[0,'smug']]}],
   texts:[[.1,2.6,'bubble','А что если все видели бы в кого ты влюблён',{actor:'aya'}]]},
  {w:wi('Над'),set:'hallway',camera:{move:'pull',follow:'tema'},actors:[{id:'tema',char:'tema',at:[-.4,4.6],moods:[[0,'shock']],reacts:[[.2,'jump']]}],
   texts:[[0,9,'neon','АЯ',{actor:'tema'}]]},
  {w:wi('Он'),set:'bedroom',camera:{move:'push',follow:'tema',focusIn:true},actors:[{id:'tema',char:'tema',at:[-.3,4.8],moods:[[0,'sleepy']]}],
   texts:[[.1,2.4,'thought','Это просто сон',{actor:'tema'}]]},
  {w:wi('Но'),set:'kitchen',camera:{move:'panR'},actors:[{id:'m',char:'мама_темы',at:[-1,5],gestures:[[0,'phone']],moods:[[0,'wink']],reacts:[[.6,'lean']]},{id:'p',char:'папа_темы',at:[1.4,5.2],gestures:[[.3,'facepalm']],reacts:[[.4,'slump']]}],
   texts:[[.3,2.4,'tag','ЧИТАЕТ ВСЁ',{actor:'m',dx:140,dy:-260}]]},
  {w:wi('Девять'),insert:{type:'counter',from:0,to:9658107,label:'просмотров',icon:'play'},camera:{move:'push'}},
  {w:wi('Потом'),set:'basement',camera:{move:'hold'},actors:[{id:'tema',char:'tema',at:[0,5],moods:[[0,'fear']],reacts:[[.1,'flinch']]}],fx:[[0,'alarm',{dur:2.2}]]},
  {w:wi('Мама'),insert:{type:'phone',mode:'chat',title:'Мама',msgs:[[.2,'Где ты?','them'],[.8,'Я всё знаю','them'],[1.5,'Ой','me']]}},
  {w:wi('Затем'),insert:{type:'tv',title:'Мама которая слышит',ticker:'СРОЧНО: мама слышит мысли сына — 9 658 107 просмотров',live:true}},
  {w:wi('Двести'),insert:{type:'timeline',marks:[[.35,'ДЕНЬ 452','#e5262d'],[.9,'ДЕНЬ 731','#3a8af0']],span:[.35,.9],spanLabel:'279 ДНЕЙ'}},
  {w:wi('На'),insert:{type:'note',lines:['ОНА НЕ ЛЮБИТ','ГРИБЫ'],cross:true}},
  {w:wi('Теперь'),insert:{type:'map',dots:40,label:'61 ГОРОД'}},
 ]};
