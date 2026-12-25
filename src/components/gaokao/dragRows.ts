/** 拖动排序。单独一个文件是为了按需下载，见 VolunteerPanel.vue */
import { Reorder } from 'motion-v'
import type { Component } from 'vue'

export const Group: Component = Reorder.Group, Item: Component = Reorder.Item
