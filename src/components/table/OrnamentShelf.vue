<script setup lang="ts">
/** 抽屉里的小摆件和窗外的天气：挑一件摆到桌角，或者换个窗景。 */
import { play, vibrate } from '../../design-system/sound'
import { fishOnLedge, ornament, ORNAMENTS, putFish, putOut, setWeather, SKIES, weatherPref, type OrnamentKind, type WeatherPref } from '../desk/deskLife'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import SegmentedControl from '../ui/SegmentedControl.vue'

const kinds = Object.entries(ORNAMENTS) as Array<[OrnamentKind, (typeof ORNAMENTS)[OrnamentKind]]>
const skies = (Object.entries(SKIES) as Array<[WeatherPref, (typeof SKIES)[WeatherPref]]>).map(([value, s]) => ({ value, label: s.name.slice(-2) }))
/** 木鱼摆在首页，其余的摆在桌角 */
const out = (kind: OrnamentKind) => ornament.value === kind || (kind === 'woodfish' && fishOnLedge.value)
function pick(kind: OrnamentKind) { if (kind === 'woodfish') putFish(out(kind) ? 'drawer' : 'home'); else putOut(out(kind) ? null : kind); play('wood'); vibrate(8) }
</script>

<template>
  <div class="shelf">
    <ul><li v-for="[id, o] in kinds" :key="id"><button type="button" data-silent :aria-pressed="out(id)" @click="pick(id)"><HandIcon :name="o.icon" :size="30" /><span><b>{{ o.name }}</b><small>{{ o.hint }}</small></span><em>{{ out(id) ? '收回来' : id === 'woodfish' ? '摆到首页' : '摆到桌角' }}</em></button></li></ul>
    <section aria-label="窗外的天气"><p><b><HandIcon :name="SKIES[weatherPref].icon" :size="18" /> 窗外的天气</b><small>窗影落在四大空间的桌面上，放着雨声时会自己下雨</small></p><SegmentedControl :model-value="weatherPref" block small label="窗外的天气" :options="skies" @update:model-value="setWeather" /></section>
  </div>
</template>

<style scoped>
.shelf { display: grid; gap: 14px; } ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 11px; margin: 0; padding: 0; list-style: none; }
li button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 13px; border: 1.5px solid #211b162e; border-radius: 12px; background: #fffaf0; color: #211b16; text-align: left; box-shadow: 0 2.5px 0 var(--lip-edge, #7d532a); transition: transform .18s var(--ease-spring), box-shadow .14s; } li button:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--lip-edge, #7d532a); } [data-theme='dark'] li button { background: #ddd2bd; } li [aria-pressed='true'] { border-color: #d94a2b; }
li span { flex: 1; min-width: 0; } li b { display: block; color: #211b16; font-size: 14px; line-height: 1.4; } li small { display: block; color: #5d4f40; font-size: 11.5px; line-height: 1.5; } em { flex: none; padding: 4px 9px; border-radius: 7px; background: #c94a28; color: #fffdf7; font-size: 11.5px; font-style: normal; font-weight: 700; }
section { display: grid; gap: 10px; padding: 13px; border-radius: 14px; background: var(--surface); } section b { display: block; color: var(--text-h); font-size: 14px; } section small { font-size: 12px; }
</style>
