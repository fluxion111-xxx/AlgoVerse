// Teaching graphs use the bundled algorithm, graph views and animation manager.
window.finalGraphLessons = {
  "struct-final-relax": {"algorithm":"Graph.Dijkstra","graphs":[[[0,1,8],[0,2,2],[2,1,2],[1,5,1],[2,5,9]],[[0,1,8],[0,2,9],[2,1,2],[1,5,1],[2,5,9]]],"target":5,"expected":[5,9]},
  "struct-final-hop": {"algorithm":"Graph.Dijkstra","graphs":[[[0,4,9],[0,1,2],[1,2,2],[2,4,2],[4,7,1]],[[0,4,3],[0,1,2],[1,2,2],[2,4,2],[4,7,1]]],"target":7,"expected":[7,4]},
  "struct-final-direction": {"algorithm":"Graph.Dijkstra","graphs":[[[0,1,2],[1,5,2],[5,3,1],[7,3,1],[7,4,2]],[[0,1,2],[1,5,2],[5,3,1],[3,7,1],[7,4,2]]],"target":4,"expected":[-1,8]},
  "struct-final-cut": {"algorithm":"Graph.Prim","graphs":[[[0,1,2],[0,2,3],[1,2,1],[2,5,8],[5,6,2],[5,7,3],[6,7,1]],[[0,1,2],[0,2,3],[1,2,1],[2,5,8],[1,6,4],[5,6,2],[5,7,3],[6,7,1]]],"target":0,"expected":[14,10]},
  "struct-final-cycle": {"algorithm":"Graph.Prim","graphs":[[[0,1,2],[1,2,3],[2,0,8],[2,6,2],[6,7,1]],[[0,1,2],[1,2,3],[2,0,1],[2,6,2],[6,7,1]]],"target":0,"expected":[8,6]},
  "struct-final-forest": {"algorithm":"Graph.Prim","graphs":[[[0,1,3],[1,3,2],[3,5,1],[2,4,4],[4,7,2],[2,6,1]],[[0,1,3],[1,3,2],[3,5,1],[5,6,5],[2,4,4],[4,7,2],[2,6,1]]],"target":0,"expected":[6,18]},
  "struct-final-broadcast": {"algorithm":"Graph.BFS","graphs":[[[0,1],[0,2],[1,3],[2,3],[5,3],[5,6],[6,7]],[[0,1],[0,2],[1,3],[2,3],[3,5],[5,6],[6,7]]],"target":0,"expected":[4,7]},
  "struct-final-island": {"algorithm":"Graph.BFS","graphs":[[[0,1],[0,2],[1,3],[2,3],[3,5],[5,7],[4,6]],[[0,1],[0,2],[1,3],[2,3],[2,4],[6,7],[5,7],[4,6]]],"target":0,"expected":[6,7]},
  "struct-final-asym": {"algorithm":"Graph.Floyd","graphs":[[[0,1,2],[1,3,2],[3,5,1],[5,2,4],[2,0,6]],[[0,1,2],[1,3,2],[3,5,1],[5,2,4],[2,0,1]]],"target":[5,0],"expected":[10,5]},
  "struct-final-relay": {"algorithm":"Graph.Floyd","graphs":[[[0,7,15],[0,1,3],[1,7,9],[1,5,2],[5,7,2]],[[0,7,15],[0,1,3],[1,7,9],[5,1,2],[5,7,2]]],"target":[0,7],"expected":[7,12]},
  "struct-final-positive-cycle": {"algorithm":"Graph.Floyd","graphs":[[[0,1,2],[1,2,4],[2,0,3],[2,6,1]],[[0,1,2],[1,2,4],[0,2,3],[2,6,1]]],"target":[1,0],"expected":[7,-1]},
  "struct-final-terminal": {"algorithm":"Graph.Floyd","graphs":[[[0,1,2],[1,5,3],[2,5,2],[5,7,1],[3,2,2]],[[0,1,2],[1,5,3],[2,5,2],[5,7,1],[7,3,2],[3,2,2]]],"target":[7,5],"expected":[-1,6]}
};
