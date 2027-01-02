// Ancient Chinese Military Battlefield Voice Acting & Chess Commentary Engine (战阵语音配音引擎)
// Features:
//  - Smart Neural Voice Ranking & Multi-Persona Casting (Male General / Female Marshal / Strategist / Dark Sovereign)
//  - Priority Queue, Cooldown & Non-Repeating Line Selection (mirrors cinema battlefield commentary pacing)
//  - Automatic Smooth Audio Bus Ducking while speaking + Chrome speechSynthesis stall watchdog
//  - Full Bilingual Chinese (古风将领台词) & English Script for Openings, Castling, En Passant,
//    Per-Piece Captures, Queen Loss, Check, Promotion, Undo, Idle Taunts, Campaign Bosses & Checkmate!

import { getLang } from "./i18n.js";

// Named chess openings recognized during play
export const OPENING_BOOK = {
  "e2e4 c7c5": "open_sicilian",
  "e2e4 e7e6": "open_french",
  "e2e4 e7e5 g1f3 b8c6 f1c4": "open_italian",
  "e2e4 e7e5 g1f3 b8c6 f1b5": "open_spanish",
  "d2d4 d7d5 c2c4": "open_qgambit",
};

// Bilingual [zh, en, persona] line pools
// Personas: "hero" (White General), "dark" (Black Sovereign), "female" (Marshal), "sage" (Strategist), "emperor" (Imperial)
const VOICE_LINES = {
  // Match Opening
  debut_w: [
    ["金鼓齐鸣，白玉金甲军列阵出击！", "Sound the war drums! Jade Imperial Legion, advance!", "emperor"],
    ["边关月明，三军听令，破敌就在今朝！", "Beneath the pass moon, armies forward — victory is ours!", "hero"],
    ["汉旗猎猎，全军出阵，迎战玄铁之师！", "Raise the banners! March forth against the Obsidian horde!", "hero"],
  ],
  debut_b: [
    ["玄铁赤焰，焚尽雄关，随我杀敌！", "Obsidian and crimson flame! Crush their fortress line!", "dark"],
    ["黑甲铁骑听令，踏平白玉棋台！", "Iron legion, charge! Shatter the jade battlements!", "dark"],
  ],
  debut_duo: [
    ["双雄对垒，金鼓已鸣，请二位将军各展奇谋！", "Two commanders meet upon the pass. Let the battle begin!", "sage"],
  ],
  reprise: [
    ["战火未熄，重返雄关，续演未竟之局！", "Back to the battlements — resume the battle!", "hero"],
    ["硝烟再起，诸将各归本位！", "The smoke clears — commanders back to your posts!", "emperor"],
  ],
  voice_ready: [
    ["三军听令，将领语音已就绪！", "Commanders standing by — battlefield voices active!", "emperor"],
    ["金鼓齐鸣，末将静候将军差遣！", "War drums ready — awaiting your command!", "hero"],
  ],

  // Classic Openings
  open_e4: [
    ["中兵挺进，堂堂正正之师！", "Center pawn advances — a bold and noble opening!", "sage"],
    ["先手夺中，正合兵法要诀。", "Seizing the center first — textbook strategy.", "sage"],
  ],
  open_d4: [
    ["稳扎稳打，后翼开道，深谋远虑！", "Steady and resolute, opening the royal flank.", "sage"],
  ],
  open_other: [
    ["侧翼奇兵先动，另有深意。", "A flank maneuver — cunning intent.", "sage"],
  ],
  open_sicilian: [
    ["西西里奇阵！反客为主，杀机暗藏。", "The Sicilian defense! Counter-attacking from the flank.", "sage"],
  ],
  open_french: [
    ["法兰西铁壁防御，步步为营。", "The French bastion — solid and patient.", "sage"],
  ],
  open_italian: [
    ["意大利古阵，双军剑指中路要冲！", "The Italian formation — blades aimed straight at the center!", "sage"],
  ],
  open_spanish: [
    ["西班牙长蛇阵，步步紧逼！", "The Spanish pressure — tightening the noose!", "sage"],
  ],
  open_qgambit: [
    ["后翼弃兵！以卒为饵，志在千里！", "The Queen's Gambit! Offering a footman to seize command!", "sage"],
  ],

  // Special Tactical Moves
  castle_k: [
    ["王车易位，铁壁护驾！", "Imperial castling! Fortify the Emperor!", "hero"],
    ["调车入卫，中军稳如泰山！", "The Siege Rook guards the throne — steady as a mountain!", "emperor"],
  ],
  castle_q: [
    ["长翼易位！王师固防，重车出鞘！", "Queenside castling! Fortress secured, heavy blade unleashed!", "emperor"],
  ],
  en_passant: [
    ["吃过路兵！奇兵截杀，措手不及！", "En passant! An ambush strike in passing!", "hero"],
  ],
  queen_out: [
    ["女帅亲征，锋芒毕露！", "The Marshal enters the fray — fear her blade!", "female"],
    ["长剑出鞘，本帅亲自督战！", "Blade drawn! I lead this vanguard myself!", "female"],
  ],
  knight_out: [
    ["铁骑出塞，先声夺人！", "Cavalry charges forth — thunder on the jade!", "hero"],
  ],

  // Per-Piece Captures (Attacker Callouts!)
  cap_p_w: [
    ["红缨破甲，步卒建功！", "Red-tasseled spear breaks through! Footman victorious!", "hero"],
    ["长枪突刺，斩敌先锋！", "Spear thrust strikes true!", "hero"],
  ],
  cap_p_b: [
    ["玄铁长枪，穿甲裂骨！", "Obsidian spear pierces their shield!", "dark"],
    ["挡我铁枪者，化作石俑！", "Stand before my spear and turn to stone!", "dark"],
  ],
  cap_n_w: [
    ["铁骑冲阵，势不可挡！", "Cavalry charge — unstoppable thunder!", "hero"],
    ["月牙画戟，斩敌于马下！", "Crescent halberd sweeps them from the field!", "hero"],
  ],
  cap_n_b: [
    ["乌骓踏雪，方天画戟斩敌！", "Black steed tramples! Sky-Piercer halberd claims another!", "dark"],
    ["铁蹄所至，片甲不留！", "Beneath iron hooves, none survive!", "dark"],
  ],
  cap_b_w: [
    ["八卦奇阵，化敌为俑！", "Bagua formation complete — turn to terracotta!", "sage"],
    ["羽扇轻挥，谈笑间敌将灰飞烟灭！", "A wave of the feather fan, and they crumble to clay!", "sage"],
  ],
  cap_b_b: [
    ["赤焰符阵，封印尔等魂魄！", "Crimson talismans seal your fate!", "dark"],
    ["奇门遁甲，困敌绝杀！", "Arcane formation — nowhere to flee!", "dark"],
  ],
  cap_r_w: [
    ["陌刀裂地，一斩破敌！", "Modao cleaves the earth — fortress guardian prevails!", "hero"],
    ["镇关重将在此，谁敢犯境！", "The bastion stands unbroken!", "hero"],
  ],
  cap_r_b: [
    ["重盾镇压，玄铁陌刀断山！", "Heavy shield crushes! Obsidian greatsword splits stone!", "dark"],
    ["铜墙铁壁，碾碎敌阵！", "Crushed beneath iron weight!", "dark"],
  ],
  cap_q_w: [
    ["惊鸿剑舞，斩敌酋于阵前！", "Phoenix blade dance! Vanquished on the jade!", "female"],
    ["白玉金剑，所向披靡！", "None can parry the Imperial Jian!", "female"],
  ],
  cap_q_b: [
    ["赤焰长刀，焚灭挡路之敌！", "Crimson glaive cuts through all opposition!", "female"],
    ["敢犯玄铁军威，自寻死路！", "Foolish to cross my crimson blade!", "female"],
  ],
  cap_k_w: [
    ["天子亲征，逆命者诛！", "By imperial decree, fall before the throne!", "emperor"],
  ],
  cap_k_b: [
    ["朕亲自出手，尔等俯首受死！", "The Dark Sovereign strikes personally!", "dark"],
  ],

  // Dramatic High-Value Losses (Queen / Rook)
  loss_q_me: [
    ["女帅阵亡！三军切莫慌乱，稳住阵脚！", "Our Marshal has fallen! Hold the formation!", "emperor"],
    ["痛失大帅！将士们，誓死复仇！", "Our Marshal is lost! Avenge her!", "hero"],
  ],
  loss_q_enemy: [
    ["敌军女帅已诛！胜机在我，全军压上！", "Their Marshal is slain! Press the advantage!", "hero"],
    ["斩其主帅，敌阵必乱！", "Their commander falls — victory draws near!", "female"],
  ],
  loss_r_me: [
    ["重甲车折损，速补防线！", "A Siege Rook has fallen — reinforce the flank!", "sage"],
  ],
  loss_r_enemy: [
    ["破其重车，敌军防线已开！", "Their Siege Rook shatters — the wall is breached!", "hero"],
  ],
  loss_n_me: [
    ["铁骑受挫，切莫孤军深入！", "Our Cavalry is lost — watch the flanks!", "sage"],
  ],
  loss_n_enemy: [
    ["斩其铁骑，断敌锋锐！", "Their Cavalry falls — blunt their charge!", "hero"],
  ],
  loss_b_me: [
    ["军师遭伏，阵眼已动！", "Our Strategist has fallen — guard the center!", "hero"],
  ],
  loss_b_enemy: [
    ["破敌军师，其阵法已乱！", "Their Strategist is vanquished — their formation breaks!", "sage"],
  ],

  // Check & Promotion
  check_enemy: [
    ["将军！敌王无路可逃！", "Check! Their Emperor is cornered!", "hero"],
    ["剑指龙椅，将军！", "Blades at the throne — Check!", "female"],
    ["杀入中军，将军！", "Into the royal guard — Check!", "emperor"],
  ],
  check_me: [
    ["大王危急！众将速速护驾！", "Our Emperor is in check! Protect the throne!", "sage"],
    ["敌军将军！请速退避或遮挡！", "Check against us! Defend the King!", "hero"],
  ],
  check_duo: [
    ["将军！中军告急！", "Check! The Emperor is threatened!", "sage"],
  ],
  promotion: [
    ["步卒血战立奇功，就地封将！", "A footman reaches the summit — promoted to commander!", "emperor"],
    ["小卒过河顶大车，封帅再战！", "Promoted on the battlefield! Rise in glory!", "hero"],
  ],

  // Momentum / Endgame / Undo / Idle Taunt
  adv_me: [
    ["我军兵锋正盛，乘胜追击！", "Our army dominates the pass — press onward!", "hero"],
  ],
  adv_enemy: [
    ["战局吃紧，须以奇谋反败为胜！", "The tide turns against us — seek a bold counter!", "sage"],
  ],
  endgame: [
    ["残局决胜，寸步必争！", "The endgame begins — every square decides fate!", "sage"],
  ],
  undo: [
    ["兵不厌诈，重排阵势！", "All warfare is deception — reconsider the move!", "sage"],
    ["收回成命，再思良策。", "A tactical retreat — choose wiser!", "sage"],
  ],
  idle_taunt: [
    ["将军沉吟良久，莫非已无良策？", "You hesitate, Commander — out of stratagems?", "dark"],
    ["边关夜风渐紧，请将军速速落子！", "The mountain wind grows cold. Make your move!", "sage"],
    ["棋局瞬息万变，切莫错失良机。", "Time slips away upon the pass. Command your pieces!", "hero"],
  ],

  // Endgame Checkmate / Draw
  mate_win: [
    ["将死敌王！大获全胜，鸣金凯旋！", "Checkmate! Glorious victory upon the Great Wall!", "emperor"],
    ["敌王俯首，雄关大捷！三军同庆！", "The enemy crown falls! Celebrate this triumph!", "hero"],
  ],
  mate_lose: [
    ["雄关失守，兵败如山倒……来日再图东山！", "Checkmate… the pass has fallen. We shall rise again!", "emperor"],
    ["棋差一着，甘拜下风。重整旗鼓再战！", "Outmaneuvered today. Regroup and fight again!", "sage"],
  ],
  mate_white: [
    ["将死！白玉金甲军大胜！", "Checkmate! Victory to the Jade Imperial Army!", "emperor"],
  ],
  mate_black: [
    ["将死！玄铁赤焰军称霸雄关！", "Checkmate! The Obsidian Legion conquers the pass!", "dark"],
  ],
  stalemate: [
    ["逼和！无路可走却未折王旗，实乃奇局！", "Stalemate! Cornered yet unbroken — a rare draw!", "sage"],
  ],
  draw: [
    ["势均力敌，各收兵马，握手言和！", "A hard-fought draw — both armies withdraw in honor!", "sage"],
  ],
};

// Distinct Multi-Actor Neural Voice Casting per Persona (5 characters -> 5 distinct actors when available!)
const ZH_PERSONA_PREFS = {
  hero: ["yunjian", "yunyang", "yunxi", "yunze", "kangkang", "sinji", "male", "男"],
  emperor: ["yunyang", "yunjian", "yunze", "kangkang", "zhiwei", "male", "男"],
  dark: ["yunze", "yunjian", "yunyang", "kangkang", "male", "男"],
  sage: ["yunxi", "yunyang", "yunjian", "zhiwei", "sinji", "male", "男"],
  female: ["xiaoxiao", "xiaoyi", "xiaochen", "tingting", "ting-ting", "huihui", "yaoyao", "meijia", "female", "女"],
};

const EN_PERSONA_PREFS = {
  hero: ["guy", "christopher", "ryan", "daniel", "alex", "google uk english male", "david", "male"],
  emperor: ["ryan", "george", "daniel", "guy", "google uk english male", "alex", "male"],
  dark: ["christopher", "eric", "steffan", "daniel", "david", "male"],
  sage: ["andrew", "brian", "daniel", "alex", "google us english", "male"],
  female: ["aria", "jenny", "sonia", "samantha", "google uk english female", "zira", "female"],
};

class ChineseVoiceDirector {
  constructor() {
    this.masterEnabled = true;
    this.voiceEnabled = true;
    this.unlocked = false;
    this.voices = [];
    this.speaking = null; // { priority, key, timer }
    this.queued = null; // { text, persona, priority, time, speaker }
    this.pendingTimers = new Set();
    this.lastEndTime = -99;
    this.usedKeys = new Set();
    this.onDuck = null;
    this.onSubtitle = null;
    this.onVoiceStart = null;
    this.matchStats = { captures: 0, checks: 0, undos: 0, flags: new Set() };
    this.lastActionTime = performance.now() / 1000;
    this.tauntCount = 0;

    try {
      if (localStorage.getItem("living-chess-cn-sound") === "0") this.masterEnabled = false;
      if (localStorage.getItem("living-chess-cn-voice") === "0") this.voiceEnabled = false;
    } catch {}

    this.refreshVoices();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.addEventListener?.("voiceschanged", () => this.refreshVoices());
        window.speechSynthesis.onvoiceschanged = () => this.refreshVoices();
      } catch {}
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.stopAll();
      });
    }
  }

  setCallbacks({ onDuck = null, onSubtitle = null, onVoiceStart = null } = {}) {
    this.onDuck = onDuck;
    this.onSubtitle = onSubtitle;
    this.onVoiceStart = onVoiceStart;
  }

  get enabled() {
    return this.masterEnabled && this.voiceEnabled;
  }

  setMasterEnabled(on) {
    this.masterEnabled = !!on;
    if (!this.enabled) this.stopAll();
  }

  setVoiceEnabled(on) {
    this.voiceEnabled = !!on;
    try {
      localStorage.setItem("living-chess-cn-voice", this.voiceEnabled ? "1" : "0");
    } catch {}
    if (!this.enabled) this.stopAll();
  }

  setEnabled(on) {
    this.setMasterEnabled(on);
  }

  noteUserActivity() {
    this.lastActionTime = performance.now() / 1000;
    this.tauntCount = 0;
  }

  resetMatch() {
    this.stopAll();
    this.usedKeys.clear();
    this.matchStats = { captures: 0, checks: 0, undos: 0, flags: new Set() };
    this.noteUserActivity();
  }

  refreshVoices() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length) this.voices = list;
    } catch {}
  }

  // Unlock Web Speech API cleanly on first user gesture (required by Safari/iOS & mobile Chrome)
  unlock() {
    this.refreshVoices();
    if (this.unlocked || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    this.unlocked = true;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      if (!this.speaking && !synth.speaking && typeof SpeechSynthesisUtterance !== "undefined") {
        const u = new SpeechSynthesisUtterance("");
        u.volume = 0;
        synth.speak(u);
      }
    } catch {}
  }

  isNeuralVoice(v) {
    if (!v) return false;
    const nm = `${v.name || ""} ${v.voiceURI || ""}`.toLowerCase();
    return (
      nm.includes("natural") ||
      nm.includes("neural") ||
      nm.includes("online") ||
      nm.includes("enhanced") ||
      nm.includes("premium") ||
      nm.includes("siri") ||
      nm.includes("google")
    );
  }

  pickVoice(langCode, persona) {
    if (!this.voices.length) this.refreshVoices();
    if (!this.voices.length) return null;

    const isZh = langCode !== "en";
    const prefMap = isZh ? ZH_PERSONA_PREFS : EN_PERSONA_PREFS;
    const prefs = prefMap[persona] || prefMap.hero;

    const matching = this.voices.filter((v) => {
      const l = (v.lang || "").toLowerCase();
      return isZh ? l.startsWith("zh") : l.startsWith("en");
    });
    const pool = matching.length ? matching : this.voices;

    let best = pool[0];
    let bestScore = -1e9;
    for (const v of pool) {
      const nm = `${v.name || ""} ${v.voiceURI || ""}`.toLowerCase();
      const lg = (v.lang || "").toLowerCase();
      let sc = 0;
      if (isZh) {
        if (lg.includes("cn") || lg.includes("hans")) sc += 32;
        else if (lg.includes("tw") || lg.includes("hk")) sc += 14;
      } else if (lg.includes("gb") || lg.includes("us")) {
        sc += 22;
      }
      // Strongly prefer modern Neural / Natural / Online / Enhanced voices!
      if (nm.includes("natural") || nm.includes("neural") || nm.includes("online") || nm.includes("enhanced") || nm.includes("premium")) {
        sc += 68;
      }
      if (nm.includes("google") || nm.includes("microsoft") || nm.includes("siri")) {
        sc += 22;
      }
      // Penalize legacy robotic SAPI voices when neural ones exist
      if (nm.includes("espeak") || nm.includes("compact")) sc -= 40;
      for (let i = 0; i < prefs.length; i++) {
        if (nm.includes(prefs[i])) {
          sc += 98 - i * 11;
          break;
        }
      }
      if (sc > bestScore) {
        bestScore = sc;
        best = v;
      }
    }
    return best;
  }

  personaProsody(persona, isZh, neural = false) {
    // Neural voices sound most authentic with refined pitch shifts; local voices use wider theatrical contrast
    if (neural) {
      switch (persona) {
        case "female":
          return { pitch: isZh ? 1.04 : 1.03, rate: isZh ? 1.06 : 1.03 };
        case "dark":
          return { pitch: isZh ? 0.90 : 0.90, rate: isZh ? 0.96 : 0.94 };
        case "emperor":
          return { pitch: isZh ? 0.95 : 0.95, rate: isZh ? 0.98 : 0.96 };
        case "sage":
          return { pitch: isZh ? 1.00 : 1.00, rate: isZh ? 1.01 : 0.98 };
        default: // hero
          return { pitch: isZh ? 0.97 : 0.97, rate: isZh ? 1.05 : 1.02 };
      }
    }
    switch (persona) {
      case "female":
        return { pitch: isZh ? 1.12 : 1.10, rate: isZh ? 1.08 : 1.04 };
      case "dark":
        return { pitch: isZh ? 0.78 : 0.80, rate: isZh ? 0.94 : 0.92 };
      case "emperor":
        return { pitch: isZh ? 0.86 : 0.88, rate: isZh ? 0.96 : 0.94 };
      case "sage":
        return { pitch: isZh ? 0.95 : 0.96, rate: isZh ? 0.98 : 0.96 };
      default: // hero
        return { pitch: isZh ? 0.90 : 0.92, rate: isZh ? 1.04 : 1.00 };
    }
  }

  pickLine(poolKey) {
    const arr = VOICE_LINES[poolKey];
    if (!arr || !arr.length) return null;
    const unused = [];
    for (let i = 0; i < arr.length; i++) {
      if (!this.usedKeys.has(`${poolKey}_${i}`)) unused.push(i);
    }
    const choices = unused.length ? unused : arr.map((_, i) => i);
    const idx = choices[Math.floor(Math.random() * choices.length)];
    this.usedKeys.add(`${poolKey}_${idx}`);
    const [zh, en, persona] = arr[idx];
    const lang = getLang();
    return {
      text: lang === "en" ? en : zh,
      persona,
      lang,
      key: `${poolKey}_${idx}`,
    };
  }

  // Speak either a poolKey or custom spoken quote (e.g. Campaign General intro/defeat!)
  speak(poolKeyOrCustom, { priority = 2, cooldown = 0, speaker = null, delayMs = 0 } = {}) {
    if (!this.enabled || document.hidden) return;
    if (delayMs > 0) {
      const tid = setTimeout(() => {
        this.pendingTimers.delete(tid);
        this.speak(poolKeyOrCustom, { priority, cooldown, speaker, delayMs: 0 });
      }, delayMs);
      this.pendingTimers.add(tid);
      return;
    }

    const lang = getLang();
    let payload = null;
    if (typeof poolKeyOrCustom === "string") {
      payload = this.pickLine(poolKeyOrCustom);
    } else if (poolKeyOrCustom && (poolKeyOrCustom.zh || poolKeyOrCustom.en || poolKeyOrCustom.text)) {
      payload = {
        text: poolKeyOrCustom.text || (lang === "en" ? poolKeyOrCustom.en : poolKeyOrCustom.zh),
        persona: poolKeyOrCustom.persona || "hero",
        lang,
        key: "custom",
      };
    }
    if (!payload || !payload.text) return;

    const now = performance.now() / 1000;
    if (!this.speaking && cooldown > 0 && now - this.lastEndTime < cooldown) return;

    let interrupted = false;
    if (this.speaking) {
      if (priority <= this.speaking.priority) {
        if (!this.queued || priority >= this.queued.priority) {
          this.queued = { ...payload, priority, speaker, time: now };
        }
        return;
      }
      this.interruptCurrent();
      interrupted = true;
    }

    this.playUtterance(payload, priority, speaker, interrupted);
  }

  playUtterance(payload, priority, speaker, afterCancel = false) {
    const token = { priority, key: payload.key, done: false, timer: null, speakTimer: null };
    this.speaking = token;

    const finish = () => {
      if (token.done) return;
      token.done = true;
      if (token.timer) clearTimeout(token.timer);
      if (token.speakTimer) clearTimeout(token.speakTimer);
      if (this.speaking === token) {
        this.speaking = null;
        this.lastEndTime = performance.now() / 1000;
        this.onDuck?.(false);
        this.onSubtitle?.(null);

        const next = this.queued;
        this.queued = null;
        if (next && this.lastEndTime - next.time < 3.4 && this.enabled && !document.hidden) {
          const tid = setTimeout(() => {
            this.pendingTimers.delete(tid);
            if (!this.speaking && this.enabled) {
              this.playUtterance(next, next.priority, next.speaker, false);
            }
          }, 260);
          this.pendingTimers.add(tid);
        }
      }
    };

    // Always display theatrical subtitle ribbon & play subtle character acoustic accent!
    this.onSubtitle?.({ text: payload.text, speaker, persona: payload.persona });
    this.onVoiceStart?.(payload.persona);

    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
      token.timer = setTimeout(finish, Math.max(1800, Math.min(4200, payload.text.length * 165)));
      return;
    }

    const startSpeak = () => {
      if (token.done || this.speaking !== token) return;
      try {
        const utt = new SpeechSynthesisUtterance(payload.text);
        const isZh = payload.lang !== "en";
        utt.lang = isZh ? "zh-CN" : "en-US";
        const v = this.pickVoice(payload.lang, payload.persona);
        if (v) utt.voice = v;
        const prosody = this.personaProsody(payload.persona, isZh, this.isNeuralVoice(v));
        utt.pitch = prosody.pitch;
        utt.rate = prosody.rate;
        utt.volume = 1.0;

        utt.onstart = () => {
          if (!token.done) this.onDuck?.(true);
        };
        utt.onend = finish;
        utt.onerror = finish;

        // Duck smoothly immediately and protect against Chrome's silent onend stall bug
        this.onDuck?.(true);
        const maxMs = Math.max(2400, Math.min(7500, payload.text.length * (isZh ? 290 : 120) + 1200));
        token.timer = setTimeout(finish, maxMs);

        if (synth.paused) synth.resume();
        synth.speak(utt);
      } catch {
        token.timer = setTimeout(finish, 2200);
      }
    };

    // Fix Chrome bug: calling speak() in the exact same tick as cancel() silently drops the utterance!
    if (afterCancel) {
      token.speakTimer = setTimeout(startSpeak, 65);
    } else {
      startSpeak();
    }
  }

  interruptCurrent() {
    const prev = this.speaking;
    this.speaking = null;
    if (prev) {
      prev.done = true;
      if (prev.timer) clearTimeout(prev.timer);
      if (prev.speakTimer) clearTimeout(prev.speakTimer);
    }
    try {
      const synth = window.speechSynthesis;
      if (synth && (synth.speaking || synth.pending)) synth.cancel();
    } catch {}
    this.onDuck?.(false);
    this.onSubtitle?.(null);
  }

  stopAll() {
    for (const tid of this.pendingTimers) clearTimeout(tid);
    this.pendingTimers.clear();
    this.queued = null;
    this.interruptCurrent();
  }

  // Contextual Chess Move Commentary Planner (mirrors living-chess tactical voice intelligence!)
  planMoveCommentary({
    move,
    historyUci,
    isCheck,
    isCheckmate,
    isDraw,
    isStalemate,
    playerSide,
    mode,
    materialDiff, // positive = white ahead
    piecesLeft,
  }) {
    this.noteUserActivity();
    const isDuo = mode === "duo";
    const isHumanMove = !isDuo && move.color === playerSide;
    const plan = { onClash: null, onPromo: null, onAfter: null, onEnd: null };
    const once = (flag) => {
      if (this.matchStats.flags.has(flag)) return false;
      this.matchStats.flags.add(flag);
      return true;
    };

    if (move.captured) this.matchStats.captures++;

    // 1. Checkmate / Draw finale voice
    if (isCheckmate) {
      const winner = move.color;
      if (isDuo) {
        plan.onEnd = { key: winner === "w" ? "mate_white" : "mate_black", priority: 9, speaker: { type: "k", color: winner } };
      } else {
        plan.onEnd = {
          key: winner === playerSide ? "mate_win" : "mate_lose",
          priority: 9,
          speaker: { type: "k", color: winner },
        };
      }
      return plan;
    }
    if (isDraw || isStalemate) {
      plan.onEnd = { key: isStalemate ? "stalemate" : "draw", priority: 9, speaker: { type: "b", color: "w" } };
      return plan;
    }

    // 2. Promotion & Check callouts
    if (move.promotion) {
      plan.onPromo = { key: "promotion", priority: 4, speaker: { type: move.promotion, color: move.color } };
    }
    if (isCheck && !move.promotion && this.matchStats.checks < 6) {
      this.matchStats.checks++;
      const cKey = isDuo ? "check_duo" : isHumanMove ? "check_enemy" : "check_me";
      plan.onAfter = { key: cKey, priority: 4, speaker: { type: move.piece, color: move.color } };
    }

    if (move.promotion) return plan;

    // 3. Dramatic Queen / Rook Loss or Archetype Capture Line (triggered right at duel clash!)
    if (move.captured === "q") {
      const lKey = isDuo ? "loss_q_enemy" : isHumanMove ? "loss_q_enemy" : "loss_q_me";
      plan.onClash = { key: lKey, priority: 5, speaker: { type: move.piece, color: move.color } };
      return plan;
    }
    if (move.flags.includes("e") && once("en_passant")) {
      plan.onClash = { key: "en_passant", priority: 4, speaker: { type: "p", color: move.color } };
      return plan;
    }
    if (move.captured) {
      if (move.captured === "r" && Math.random() < 0.55) {
        const rk = isDuo ? "loss_r_enemy" : isHumanMove ? "loss_r_enemy" : "loss_r_me";
        plan.onClash = { key: rk, priority: 3, speaker: { type: move.piece, color: move.color } };
      } else if (move.captured === "n" && Math.random() < 0.45) {
        const nk = isDuo ? "loss_n_enemy" : isHumanMove ? "loss_n_enemy" : "loss_n_me";
        plan.onClash = { key: nk, priority: 3, cooldown: 3.5, speaker: { type: move.piece, color: move.color } };
      } else if (move.captured === "b" && Math.random() < 0.45) {
        const bk = isDuo ? "loss_b_enemy" : isHumanMove ? "loss_b_enemy" : "loss_b_me";
        plan.onClash = { key: bk, priority: 3, cooldown: 3.5, speaker: { type: move.piece, color: move.color } };
      } else {
        plan.onClash = {
          key: `cap_${move.piece}_${move.color}`,
          priority: 3,
          cooldown: 3.5,
          speaker: { type: move.piece, color: move.color },
        };
      }
      return plan;
    }

    // 4. Non-capture tactical commentary (Castling, Named Openings, First Queen/Knight Sortie, Endgame, Advantage)
    if (plan.onAfter) return plan;

    const uciStr = historyUci.join(" ");
    if (move.flags.includes("k")) {
      this.speak("castle_k", { priority: 3, delayMs: 320, speaker: { type: "k", color: move.color } });
    } else if (move.flags.includes("q")) {
      this.speak("castle_q", { priority: 3, delayMs: 320, speaker: { type: "k", color: move.color } });
    } else if (OPENING_BOOK[uciStr] && once(OPENING_BOOK[uciStr])) {
      this.speak(OPENING_BOOK[uciStr], { priority: 2, delayMs: 360, speaker: { type: "b", color: move.color } });
    } else if (historyUci.length === 1) {
      const k = historyUci[0] === "e2e4" ? "open_e4" : historyUci[0] === "d2d4" ? "open_d4" : "open_other";
      this.speak(k, { priority: 2, delayMs: 380, speaker: { type: "b", color: "w" } });
    } else if (move.piece === "q" && once("queen_out")) {
      this.speak("queen_out", { priority: 2, cooldown: 4, delayMs: 320, speaker: { type: "q", color: move.color } });
    } else if (move.piece === "n" && historyUci.length <= 12 && once("knight_out")) {
      this.speak("knight_out", { priority: 2, cooldown: 5, delayMs: 320, speaker: { type: "n", color: move.color } });
    } else if (piecesLeft <= 10 && once("endgame")) {
      this.speak("endgame", { priority: 2, cooldown: 6, delayMs: 350, speaker: { type: "b", color: move.color } });
    } else if (!isDuo && Math.abs(materialDiff) >= 5) {
      const myAdv = playerSide === "w" ? materialDiff : -materialDiff;
      const k = myAdv > 0 ? "adv_me" : "adv_enemy";
      if (once(k)) {
        this.speak(k, { priority: 2, cooldown: 8, delayMs: 420, speaker: { type: "b", color: playerSide } });
      }
    }
    return plan;
  }

  onUndo() {
    this.stopAll();
    this.matchStats.undos++;
    if (this.matchStats.undos === 1 || this.matchStats.undos % 3 === 1) {
      this.speak("undo", { priority: 2, delayMs: 260, speaker: { type: "b", color: "w" } });
    }
  }

  // Periodic idle taunt checker (called on 1s interval when waiting for human turn)
  tickIdle(isWaitingForHuman, enemySpeaker = { type: "k", color: "b" }) {
    if (!this.enabled || !isWaitingForHuman || this.speaking || this.tauntCount >= 2) return;
    const now = performance.now() / 1000;
    if (now - this.lastActionTime > 38 + this.tauntCount * 32 && now - this.lastEndTime > 26) {
      this.tauntCount++;
      this.speak("idle_taunt", { priority: 1, speaker: enemySpeaker });
    }
  }
}

export const voice = new ChineseVoiceDirector();
