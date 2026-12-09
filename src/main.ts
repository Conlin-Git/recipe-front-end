import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'element-plus/es/components/base/style/css'
import './style.css'
import App from './App.vue'
import AppIcon from './components/common/AppIcon.vue'

createApp(App).use(createPinia()).component('AppIcon', AppIcon).mount('#app')
