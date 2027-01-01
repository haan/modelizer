import { useEdgesStore, useEqualSelector, useNodesStore } from '@xyflow/react'
import { getAssociationEndpointAllocations } from '../utils/associationUtils.js'

// React Flow updates nodes and edges independently. Share allocations only
// while both snapshots match, keeping editor and export canvases separate.
const allocations = new WeakMap()

export function getAssociationAnchorsFromState(state, edges, id) {
  if (!id) return undefined
  let cached = allocations.get(state)
  if (cached?.edges !== edges) {
    cached = { edges, anchors: getAssociationEndpointAllocations(edges, key => state.nodeLookup.get(key)) }
    allocations.set(state, cached)
  }
  return cached.anchors.get(id)
}

const samePoint = (a, b) => a?.x === b?.x && a?.y === b?.y
const sameAnchors = (a, b) => samePoint(a?.source, b?.source) && samePoint(a?.target, b?.target)

export function useAssociationAnchors(id) {
  const edges = useEdgesStore(state => state.edges)
  return useNodesStore(useEqualSelector(state => getAssociationAnchorsFromState(state, edges, id), sameAnchors))
}
