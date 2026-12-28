module Main where
import Reanimate.Ease
main = print [[curveS 2 u, curveS 2.9 u, bellS 1.75 u, cubicBezierS (0,0.81,1,1) u, reverseS (powerS 4 (reverseS u)),cubicBezierS (0,0,1,1) u] | i <- [0..2048::Int], let u = (fromIntegral i+0.0001) / 2048.0006 ]
