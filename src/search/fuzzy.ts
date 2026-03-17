import type { SearchableTableRecord, TableSearchResult } from '../incorta/types.js'
import { normalizeSearchValue, tokenizeSearchValue } from '../incorta/discovery.js'

export interface FindTablesOptions {
  limit?: number
  minScore?: number
}

function levenshteinDistance(left: string, right: string) {
  if (left === right) {
    return 0
  }

  if (left.length === 0) {
    return right.length
  }

  if (right.length === 0) {
    return left.length
  }

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  const current = new Array<number>(right.length + 1)

  for (let row = 1; row <= left.length; row += 1) {
    current[0] = row

    for (let column = 1; column <= right.length; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1
      current[column] = Math.min(
        current[column - 1]! + 1,
        previous[column]! + 1,
        previous[column - 1]! + substitutionCost,
      )
    }

    for (let column = 0; column <= right.length; column += 1) {
      previous[column] = current[column]!
    }
  }

  return previous[right.length]!
}

function buildResult(record: SearchableTableRecord, score: number, matchReason: string): TableSearchResult {
  return {
    score: Number(score.toFixed(3)),
    matchReason,
    schemaName: record.schemaName,
    tableName: record.name,
    type: record.type,
    subType: record.subType,
    rowsCount: record.rowsCount,
    qualifiedName: record.qualifiedName,
  }
}

function tokenOverlapScore(queryTokens: string[], candidateTokens: string[]) {
  if (queryTokens.length === 0 || candidateTokens.length === 0) {
    return 0
  }

  const candidateSet = new Set(candidateTokens)
  let matches = 0
  for (const token of queryTokens) {
    if (candidateSet.has(token)) {
      matches += 1
    }
  }

  return matches / queryTokens.length
}

function fuzzyTokenOverlapScore(queryTokens: string[], candidateTokens: string[]) {
  if (queryTokens.length === 0 || candidateTokens.length === 0) {
    return 0
  }

  let matches = 0

  for (const queryToken of queryTokens) {
    const didMatch = candidateTokens.some((candidateToken) => {
      if (candidateToken === queryToken) {
        return true
      }

      if (candidateToken.startsWith(queryToken) || queryToken.startsWith(candidateToken)) {
        return true
      }

      const distance = levenshteinDistance(queryToken, candidateToken)
      return distance <= 1
    })

    if (didMatch) {
      matches += 1
    }
  }

  return matches / queryTokens.length
}

function scoreRecord(query: string, queryTokens: string[], record: SearchableTableRecord) {
  const normalizedQuery = query
  const exactNameMatch = record.normalizedName === normalizedQuery
  const exactQualifiedMatch = record.normalizedQualifiedName === normalizedQuery

  if (exactNameMatch || exactQualifiedMatch) {
    return buildResult(record, 1, exactQualifiedMatch ? 'exact-qualified' : 'exact-name')
  }

  if (record.normalizedName.startsWith(normalizedQuery)) {
    return buildResult(record, 0.94, 'prefix-name')
  }

  if (record.normalizedQualifiedName.startsWith(normalizedQuery)) {
    return buildResult(record, 0.91, 'prefix-qualified')
  }

  if (record.normalizedName.includes(normalizedQuery)) {
    return buildResult(record, 0.87, 'substring-name')
  }

  if (record.normalizedQualifiedName.includes(normalizedQuery)) {
    return buildResult(record, 0.83, 'substring-qualified')
  }

  const nameTokens = record.normalizedName ? record.normalizedName.split(' ') : []
  const schemaTokens = record.normalizedSchemaName ? record.normalizedSchemaName.split(' ') : []
  const nameOverlap = tokenOverlapScore(queryTokens, nameTokens)
  const fuzzyNameOverlap = fuzzyTokenOverlapScore(queryTokens, nameTokens)
  const qualifiedOverlap = tokenOverlapScore(queryTokens, record.tokens)
  const schemaOverlap = tokenOverlapScore(queryTokens, schemaTokens)
  const tableDistance = levenshteinDistance(normalizedQuery, record.normalizedName)
  const qualifiedDistance = levenshteinDistance(normalizedQuery, record.normalizedQualifiedName)
  const bestDistance = Math.min(tableDistance, qualifiedDistance)
  const distancePenalty = bestDistance / Math.max(normalizedQuery.length, record.normalizedName.length, 1)
  const distanceScore = Math.max(0, 1 - distancePenalty)
  const score =
    nameOverlap * 0.3 +
    fuzzyNameOverlap * 0.28 +
    qualifiedOverlap * 0.14 +
    schemaOverlap * 0.03 +
    distanceScore * 0.25

  return buildResult(record, score, fuzzyNameOverlap > 0 || qualifiedOverlap > 0 ? 'token-overlap' : 'edit-distance')
}

export function rankTableMatches(
  records: SearchableTableRecord[],
  rawQuery: string,
  options: FindTablesOptions = {},
) {
  const normalizedQuery = normalizeSearchValue(rawQuery)
  if (!normalizedQuery) {
    return [] as TableSearchResult[]
  }

  const limit = options.limit ?? 10
  const minScore = options.minScore ?? 0.2
  const queryTokens = tokenizeSearchValue(rawQuery)

  return records
    .map((record) => scoreRecord(normalizedQuery, queryTokens, record))
    .filter((record) => record.score >= minScore)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score
      }

      if (left.schemaName !== right.schemaName) {
        return left.schemaName.localeCompare(right.schemaName)
      }

      return left.tableName.localeCompare(right.tableName)
    })
    .slice(0, limit)
}
