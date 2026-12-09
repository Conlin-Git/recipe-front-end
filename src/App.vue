<script setup lang="ts">
import { ElConfigProvider } from 'element-plus/es/components/config-provider/index'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { onMounted } from 'vue'
import ChatView from './views/chat/ChatView.vue'
import BaseToast from './components/common/BaseToast.vue'
import { warmPublicKey } from './utils/passwordCrypto'

// 进入页面预热登录公钥（每次会话只拉一次）：点开登录框时加密零等待
onMounted(() => warmPublicKey())
</script>

<template>
  <el-config-provider :locale="zhCn">
    <ChatView />
    <BaseToast />
  </el-config-provider>
</template>
