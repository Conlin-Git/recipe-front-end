"""Closed flared skirt, with folded hem and shaded inner lining all the way around."""
import numpy as np
from anime_head import grid_faces


def skirt_mesh():
    phase, t = np.meshgrid(np.linspace(-np.pi,np.pi,161), np.linspace(0,1,22))
    pleat = 10*phase + .30*(1-t) + .17*np.sin(2*phase)
    ridge = np.cos(pleat)
    inset = np.clip((-ridge-.37)/.63,0,1)**1.4
    width = 33 + 22*t**.92 - (1+3.6*t)*inset
    depth = 24 + 15*t - (1+3*t)*inset
    x = 148 + 2*t + width*np.sin(phase)
    z = -3 + depth*np.cos(phase)
    hem = 326 + 2*np.cos(2*phase+.4) + 1.5*np.sin(3*phase) - 1.8*inset
    waist = 267.5 + 2*np.sin(phase+.3)
    y = waist + t*(hem-waist)
    outer = np.stack((x,y,z),axis=-1)
    shade = .99-.28*inset+.035*np.sin(pleat)-.08*(1-t)**4
    colors = shade[...,None]*np.array([77,74,79])
    # Turn the last section inward and upward so the underside is lined.
    lining = outer.copy()
    lining[...,0]=149+(x-149)*.965
    lining[...,2]=-3+(z+3)*.955
    lining[...,1]-=.9
    n=phase.size
    faces=grid_faces(*t.shape)
    hem_indices=np.arange(n-phase.shape[1],n-1)
    rim=np.vstack((np.stack((hem_indices,hem_indices+n,hem_indices+1),axis=1),
                   np.stack((hem_indices+1,hem_indices+n,hem_indices+n+1),axis=1)))
    return (np.vstack((outer.reshape(-1,3), lining.reshape(-1,3))),
            np.vstack((faces,faces[:,::-1]+n,rim)),
            np.vstack((colors.reshape(-1,3),(colors*.64).reshape(-1,3))))
