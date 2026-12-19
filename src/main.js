import './assets/main.css'

import { createApp } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import router from './router/index.js'

// Defer service-worker installation (and its precache downloads) until the page has loaded.
registerSW({ immediate: false })

createApp(App).use(router).mount('#app')
