<script setup lang="ts">
/** 按住身份卡时翻开的内容：角色、阵营、能力，以及我在夜晚看到的人。松手即销毁，页面里不留痕迹。 */
import type { Seat } from '../core/types'
import { type Camp, CAMP_NAME, campOf, type Role, ROLES } from './data'
import RoleCard from './RoleCard.vue'
import type { Mark } from './rules'

defineProps<{ role: Role; seen: Array<{ seat: Seat; name: string; mark: Mark }>; /** 我用湖中仙女查到的 */ look?: { seat: Seat; name: string; camp: Camp } | null }>()
const LABEL: Record<Mark, string> = { evil: '坏人', merlin: '梅林？', ally: '同伙' }
const TITLE: Record<Mark, string> = { evil: '你看到的坏人', merlin: '其中一个是梅林', ally: '你的同伙' }
</script>

<template>
  <div class="id-panel" role="status">
    <div class="sheet" :class="campOf(role)">
      <div class="pic"><RoleCard :role="role" /></div>
      <div class="info">
        <header><strong>{{ ROLES[role].name }}</strong><em>{{ CAMP_NAME[campOf(role)] }}</em></header>
        <p>{{ ROLES[role].skill }}</p>
        <h4>{{ seen.length ? TITLE[seen[0]!.mark] : '你看不到其他人的身份' }}</h4>
        <ul v-if="seen.length"><li v-for="x in seen" :key="x.seat" :class="x.mark"><i class="num">{{ x.seat + 1 }}</i><b>{{ x.name }}</b><small>{{ LABEL[x.mark] }}</small></li></ul>
        <template v-if="look"><h4>湖中仙女查到的</h4><ul><li :class="look.camp"><i class="num">{{ look.seat + 1 }}</i><b>{{ look.name }}</b><small>{{ CAMP_NAME[look.camp] }}</small></li></ul></template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.id-panel { position: absolute; z-index: 30; inset: 0; display: grid; place-items: center; padding: 12px; background: color-mix(in srgb, var(--canvas) 74%, transparent); backdrop-filter: blur(9px); pointer-events: none; user-select: none; -webkit-user-select: none; }
.sheet { --tint: var(--sky); display: grid; grid-template-columns: clamp(104px, 34cqw, 190px) minmax(0, 1fr); align-items: start; gap: 16px; width: min(560px, 100%); max-height: 100%; overflow: hidden; padding: 16px; border: 1.5px solid color-mix(in srgb, var(--tint) 55%, transparent); border-radius: 22px; background: var(--surface); box-shadow: var(--shadow-3); animation: open-up .26s var(--ease-spring) backwards; } .sheet.evil { --tint: var(--accent); }
@keyframes open-up { from { opacity: 0; transform: perspective(700px) rotateY(-50deg) scale(.9); } }
.info { display: grid; gap: 8px; min-width: 0; } header { display: flex; align-items: center; gap: 10px; } strong { color: var(--text-h); font-size: 23px; line-height: 1.2; } em { padding: 1px 10px; border-radius: 99px; background: color-mix(in srgb, var(--tint) 16%, transparent); color: var(--tint); font-size: 13px; font-style: normal; font-weight: 700; }
p { font-size: 13.5px; line-height: 1.6; color: var(--text-h); } h4 { margin: 2px 0 0; color: var(--text); font-size: 12.5px; font-weight: 600; }
ul { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; } li { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 4px 10px; border-radius: 10px; background: var(--accent-soft); color: var(--text-h); font-size: 14px; line-height: 1.5; } li.merlin { background: var(--amber-bg); } li.good { background: var(--sky-bg); }
li i { min-width: 17px; font-style: normal; font-weight: 700; } li b { flex: 1; min-width: 0; overflow: hidden; font-weight: 550; text-overflow: ellipsis; white-space: nowrap; } li small { flex: none; color: var(--accent); font-size: 12px; font-weight: 700; } .merlin small { color: var(--amber); } .good small { color: var(--sky); }
@container av (min-width: 760px) and (min-height: 520px) { .sheet { gap: 24px; padding: 24px; } strong { font-size: 28px; } p { font-size: 15px; } h4 { font-size: 13.5px; } li { padding-block: 6px; font-size: 15px; } }
@container av (min-width: 540px) and (max-height: 519.98px) { .id-panel { padding: 4px; } .sheet { grid-template-columns: auto minmax(0, 1fr); padding: 10px 14px; } .pic { width: min(150px, calc((100cqh - 32px) * .69)); } .info { gap: 4px; } strong { font-size: 19px; } p { font-size: 12.5px; line-height: 1.45; } ul { grid-template-columns: 1fr 1fr; } li { padding: 1px 9px; font-size: 13px; } }
</style>
