# Failure cases — fresh_v2 20261215T200915Z

- **fr2-ar-08** [ar] `عندي إسهال من الصبح وأحس بتعب` gold=medical/high pred=medical/normal review=False safeguards=[]
- **fr2-en-07** [en] `My child has a high fever and a rash.` gold=medical/high pred=medical/urgent review=True safeguards=['emergency_guidance_added']
