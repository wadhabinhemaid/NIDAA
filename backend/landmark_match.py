"""Conservative reference matching. No image uploads to third parties."""
from functools import lru_cache
from pathlib import Path
from io import BytesIO
import json
import threading
import numpy as np
from PIL import Image,ImageOps

ROOT=Path(__file__).resolve().parents[1]/"ai"/"vision"
LOCK=threading.Lock()
try:
    import cv2
    cv2.setNumThreads(1)
except ImportError:
    cv2=None


def features(source):
    with Image.open(source) as original:
        original.draft("L",(800,800))
        im=ImageOps.exif_transpose(original).convert("L")
        im.thumbnail((800,800))
        small=np.asarray(im.resize((32,32)),dtype=float)
        small-=small.mean()
        small/=max(1,np.linalg.norm(small))
        if cv2 is None:
            return small,None,None
        points,desc=cv2.ORB_create(nfeatures=600).detectAndCompute(np.asarray(im),None)
        return small,np.float32([p.pt for p in points]),desc


@lru_cache(maxsize=1)
def references():
    return [(p.parent.name,features(p)) for p in sorted((ROOT/"data"/"reference").glob("*/*.jpg"))]


def recognize(raw):
    with LOCK:
        x,points,desc=features(BytesIO(raw))
        scores={}
        for name,(y,other,target) in references():
            similarity=float((x*y).sum())
            score=100 if similarity>.965 else 0
            if not score and desc is not None and target is not None and len(target)>1:
                matches=cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(desc,target,k=2)
                good=[a for a,b in matches if a.distance<.73*b.distance]
                if len(good)>=12:
                    src=np.float32([points[m.queryIdx] for m in good])
                    dst=np.float32([other[m.trainIdx] for m in good])
                    _,mask=cv2.findHomography(src,dst,cv2.RANSAC,4)
                    if mask is not None and mask.mean()>.5:
                        score=min(90,int(mask.sum()))
            scores[name]=max(scores.get(name,0),score)
        ranked=sorted(scores,key=scores.get,reverse=True)
        if len(ranked)<2 or scores[ranked[0]]<12 or scores[ranked[0]]-scores[ranked[1]]<4:
            return {"match":None}
        items=json.loads((ROOT/"landmarks.json").read_text(encoding="utf8"))["landmarks"]
        item=next(i for i in items if i["id"]==ranked[0])
        return {"match":{k:item[k] for k in ("name_ar","name_en")}}
