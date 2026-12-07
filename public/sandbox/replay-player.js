// Contrôleur du lecteur de replay (boutons Play / tours / vitesse / thème / son), repris tel quel de
// replay-embed.js de Pokémon Showdown (https://play.pokemonshowdown.com/js/replay-embed.js),
// © Guangcong Luo, licence MIT.
// Seule différence : replay-embed.js charge les scripts Showdown tous en même temps, dans le désordre
// (data/graphics.js pouvait s'exécuter avant js/battledata.js : images d'effets cassées, ex. Stealth Rock).
// Ici, sandbox/replay.html les charge dans l'ordre, et replay.js appelle Replays.init() une fois le log arrivé.
// Autre différence : « Go to turn... » ouvre un petit champ à côté du bouton, car prompt() est bloqué
// dans une page sandbox.

// Les scripts Showdown publient leurs objets via `exports` : à définir avant de les charger.
window.exports = window;

var Replays={
$el:null,
battle:null,
muted:false,
init:function(){var _this=this;
this.$el=$('.wrapper');
if(!this.$el.length){
$('body').append('<div class="wrapper replay-wrapper" style="max-width:1180px;margin:0 auto"><div class="battle"></div><div class="battle-log"></div><div class="replay-controls"></div><div class="replay-controls-2"></div>');
this.$el=$('.wrapper');
}

var id=$('input[name=replayid]').val()||'';
var log=($('script.battle-log-data').text()||'').replace(/\\\//g,'/');

this.$el.on('click','.chooser button',function(e){
_this.clickChangeSetting(e);
});
this.$el.on('click','button',function(e){
var action=$(e.currentTarget).data('action');
if(action)_this[action]();
});

this.battle=new Battle({
id:id,
$frame:this.$('.battle'),
$logFrame:this.$('.battle-log'),
log:log.split('\n'),
isReplay:true,
paused:true,
autoresize:true
});

this.$('.replay-controls-2').html('<div class="chooser leftchooser speedchooser"> <em>Speed:</em> <div><button value="hyperfast">Hyperfast</button><button value="fast">Fast</button><button value="normal" class="sel">Normal</button><button value="slow">Slow</button><button value="reallyslow">Really Slow</button></div> </div> <div class="chooser colorchooser"> <em>Color&nbsp;scheme:</em> <div><button class="sel" value="light">Light</button><button value="dark">Dark</button></div> </div> <div class="chooser soundchooser" style="display:none"> <em>Music:</em> <div><button class="sel" value="on">On</button><button value="off">Off</button></div> </div>');


var rc2=this.$('.replay-controls-2')[0];

if(rc2)rc2.innerHTML=rc2.innerHTML;

if(window.HTMLAudioElement)$('.soundchooser, .startsoundchooser').show();
this.update();
this.battle.subscribe(function(state){return _this.update(state);});
},
$:function(sel){
return this.$el.find(sel);
},
clickChangeSetting:function(e){
e.preventDefault();
var $chooser=$(e.currentTarget).closest('.chooser');
var value=e.currentTarget.value;
this.changeSetting($chooser,value,$(e.currentTarget));
},
changeSetting:function(type,value,valueElem){
var $chooser;
if(typeof type==='string'){
$chooser=this.$('.'+type+'chooser');
}else{
$chooser=type;
type='';
if($chooser.hasClass('colorchooser')){
type='color';
}else if($chooser.hasClass('soundchooser')){
type='sound';
}else if($chooser.hasClass('speedchooser')){
type='speed';
}
}
if(!valueElem)valueElem=$chooser.find('button[value='+value+']');

$chooser.find('button').removeClass('sel');
valueElem.addClass('sel');

switch(type){
case'color':
if(value==='dark'){
$(document.body).addClass('dark');
}else{
$(document.body).removeClass('dark');
}
break;

case'sound':

this.muted=value==='off';
this.battle.setMute(this.muted);
this.$('.startsoundchooser').remove();
break;

case'speed':
var fadeTable={
hyperfast:40,
fast:50,
normal:300,
slow:500,
reallyslow:1000
};
var delayTable={
hyperfast:1,
fast:1,
normal:1,
slow:1000,
reallyslow:3000
};
this.battle.messageShownTime=delayTable[value];
this.battle.messageFadeTime=fadeTable[value];
this.battle.scene.updateAcceleration();
break;
}
},
update:function(state){
if(state==='error'){
var m=/^([a-z0-9]+)-[a-z0-9]+-[0-9]+$/.exec(this.battle.id);
if(m){
this.battle.scene.message('<hr /><div class="chat">This replay was uploaded from a third-party server (<code>'+BattleLog.escapeHTML(m[1])+'</code>). It contains errors.</div><div class="chat">Replays uploaded from third-party servers can contain errors if the server is running custom code, or the server operator has otherwise incorrectly configured their server.</div>');
}
return;
}

if(BattleSound.muted&&!this.muted)this.changeSetting('sound','off');

if(this.battle.paused){
var resetDisabled=!this.battle.started?' disabled':'';
this.$('.replay-controls').html('<button data-action="play"><i class="fa fa-play"></i> Play</button><button data-action="reset"'+resetDisabled+'><i class="fa fa-undo"></i> Reset</button> <button data-action="rewind"><i class="fa fa-step-backward"></i> Last turn</button><button data-action="ff"><i class="fa fa-step-forward"></i> Next turn</button> <button data-action="ffto"><i class="fa fa-fast-forward"></i> Go to turn...</button> <button data-action="switchViewpoint"><i class="fa fa-random"></i> Switch sides</button>');
}else{
this.$('.replay-controls').html('<button data-action="pause"><i class="fa fa-pause"></i> Pause</button><button data-action="reset"><i class="fa fa-undo"></i> Reset</button> <button data-action="rewind"><i class="fa fa-step-backward"></i> Last turn</button><button data-action="ff"><i class="fa fa-step-forward"></i> Next turn</button> <button data-action="ffto"><i class="fa fa-fast-forward"></i> Go to turn...</button> <button data-action="switchViewpoint"><i class="fa fa-random"></i> Switch sides</button>');
}
},
pause:function(){
this.battle.pause();
},
play:function(){
this.battle.play();
},
reset:function(){
this.battle.reset();
},
ff:function(){
this.battle.seekBy(1);
},
rewind:function(){
this.battle.seekBy(-1);
},
ffto:function(){
var battle=this.battle;
var $old=this.$('.turn-input');
if($old.length){$old.focus();return;}
var $input=$('<input class="turn-input" type="text" size="6" placeholder="Turn" aria-label="Turn">');
this.$('[data-action="ffto"]').after($input);
$input.focus();
$input.on('keydown',function(e){
if(e.key==='Escape'){$input.remove();return;}
if(e.key!=='Enter')return;
var turn=$input.val().trim();
$input.remove();
if(!turn)return;
if(turn==='e'||turn==='end'||turn==='f'||turn==='finish')turn=Infinity;
turn=Number(turn);
if(!isNaN(turn)&&turn>=0)battle.seekTurn(turn);
});
$input.on('blur',function(){$input.remove();});
},
switchViewpoint:function(){
this.battle.switchViewpoint();
}
};

