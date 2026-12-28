import type { Options } from '../../api/gaokao'

/** 这个省有投档记录的科类。旧高考的科类只剩一分一段表，选了一所学校也查不到；后端没给、这个省还没有投档时，照旧全列 */
export function tracksWithSchools(options: Options | null, province: string): string[] {
  const own = options?.province_admission_tracks?.[province]
  return own?.length ? own : options?.province_tracks[province] ?? []
}
