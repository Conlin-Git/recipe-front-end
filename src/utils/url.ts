/** 外链只放行 http(s)。单独成文件：只要这一个判断的页面不必带上整个清洗库。 */
export const safeUrl = (url?: string | null) => (url && /^https?:\/\//i.test(url) ? url : undefined)
