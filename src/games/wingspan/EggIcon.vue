<template><svg class="egg" viewBox="0 0 20 24" aria-hidden="true"><path d="M10 1.500c4.500 0 8 6.500 8 12a8 8 0 0 1-16 0c0-5.500 3.500-12 8-12Z" class="shell" stroke="#211b16" stroke-width="1.700" /><path d="M5.400 9.500c.6-2 1.600-3.700 2.800-4.700" fill="none" stroke="#fffdf7" stroke-width="1.500" stroke-linecap="round" /><g fill="#a5774a"><circle cx="7" cy="11" r="1.200" /><circle cx="12.500" cy="8.500" r="1" /><circle cx="11.500" cy="15" r="1.400" /><circle cx="6.500" cy="17" r="1" /></g></svg></template>

<style scoped>
/* 斑点彩蛋：外层用 --shell 换壳色，三种栖息地各一种 */
.shell { fill: var(--shell, #cfe5ea); }
.egg { display: block; flex: none; width: calc(var(--egg, 15px) * .84); height: var(--egg, 15px); }
</style>
