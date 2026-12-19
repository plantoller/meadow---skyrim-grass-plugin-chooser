from pathlib import Path
import os,re
def detect(home,old):
    root=next((d.parent for d in [home,*list(home.parents)[:5]] if d.name.lower()=='mods'),None)
    if not root:
        root=next((d for d in [home,*list(home.parents)[:3]] if (d/'ModOrganizer.ini').exists() or ((d/'mods').is_dir() and (d/'profiles').is_dir())),None)
    if not root and old.get('mods'):root=Path(old['mods']).parent
    if not root:return dict(old)
    ini=root/'ModOrganizer.ini';vals={}
    if ini.is_file():
        for line in ini.read_text('utf-8-sig',errors='replace').splitlines():
            if '=' not in line:continue
            k,v=line.split('=',1);v=v.strip().strip('"')
            if v.startswith('@ByteArray('):v=v[11:-1]
            vals[k.strip().lower()]=v.replace(chr(92)*2,'/')
    def setting(k,default):
        v=vals.get(k) or str(default)
        v=v.replace('%BASE_DIR%',str(root))
        a=Path(os.path.expandvars(v));return a if a.is_absolute() else root/a
    root=setting('base_directory',root)
    mods=setting('mod_directory',root/'mods')
    games=[setting('gamepath',root)]
    for d in root.iterdir() if root.is_dir() else []:
        if re.sub('[ _-]','',d.name.lower()) in ('stockgame','gameroot','skyrim','skyrimse','skyrimspecialedition','game'):games.append(d)
    game=next((d for d in games if (d/'Data'/'Skyrim.esm').is_file()),None)
    return dict(profilesRoot=str(setting('profiles_directory',root/'profiles')),overwriteRoot=str(setting('overwrite_directory',root/'overwrite')),data=str(game/'Data') if game else old.get('data',''),game=str(game) if game else '',mods=str(mods) if mods.is_dir() else old.get('mods',''),profile='',out=old.get('out',str(root/'Meadow Output')),instance=str(root))
