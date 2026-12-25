<script setup lang="ts">
/**
 * 过年那几天，宽屏正文两边各挂一盏灯笼、贴一条春联。只在四大空间出现，纯装饰，不挡点击。
 * 屏幕窄就没有地方贴，手机上看顶栏的挂签和灯绳上的小灯笼。
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { SPACES } from '../shell/spaces'

const route = useRoute()
const shown = computed(() => SPACES.some((s) => s.to === route.path))
/** 从右往左读，上联贴在右边。2027 是羊年，下一年换档期时记得一起换 */
const LINES = [{ side: 'right', text: '三羊开泰迎新岁' }, { side: 'left', text: '四座围炉过大年' }]
</script>

<template>
  <div v-if="shown" class="couplets" aria-hidden="true">
    <div v-for="line in LINES" :key="line.side" class="hung" :class="line.side"><i class="lantern" /><p><span v-for="(c, i) in line.text" :key="i">{{ c }}</span></p></div>
  </div>
</template>

<style scoped>
.couplets { display: none; }
/* 正文最宽 1020px，两边各剩一条空白，挂在空白正中；窄一点的电脑上往里靠，让开最右边的灯绳 */
@media (min-width: 1264px) and (min-height: 660px) {
  .couplets { display: block; }
  .hung { position: fixed; z-index: 34; top: calc(var(--nav-h) + var(--safe-t)); display: grid; justify-items: center; gap: 20px; width: 52px; pointer-events: none; }
  .left { left: max(56px, (100vw - 1020px) / 4 - 26px); } .right { right: max(56px, (100vw - 1020px) / 4 - 26px); }
}
.lantern { width: 46px; height: 58px; background: var(--feast-lantern, none) center / contain no-repeat; }
p {
  position: relative; display: grid; justify-items: center; gap: 5px; padding: 15px 0 17px; width: 46px; border: 1.5px solid #8f2411; border-radius: 3px; outline: 1px solid rgba(246, 211, 101, .75); outline-offset: -5px;
  background: radial-gradient(circle at 30% 20%, rgba(246, 211, 101, .5) 0 1px, transparent 1.4px) 0 0 / 17px 23px, radial-gradient(circle at 70% 60%, rgba(246, 211, 101, .4) 0 .8px, transparent 1.2px) 0 0 / 13px 19px, #cf3a20;
  box-shadow: 0 2px 0 #8f2411, 0 10px 18px -10px rgba(38, 28, 16, .5);
}
p::before { content: ''; position: absolute; inset: -8px -6px auto; height: 14px; background: var(--feast-snow, none) center / 100% 100% no-repeat; }
span { color: #211b16; font: 900 25px/1.16 var(--serif); }
[data-theme='dark'] p { filter: brightness(.82); }
</style>
