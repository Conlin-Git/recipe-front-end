declare module 'virtual:game-assets' {
  /** 不带扩展名的相对路径 → 带内容指纹的地址 */
  const assets: Record<string, string>
  export default assets
}
