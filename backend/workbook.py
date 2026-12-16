"""Minimal XLSX with inline string cells, never formulas."""
from io import BytesIO
from zipfile import ZipFile, ZIP_DEFLATED
from xml.sax.saxutils import escape
import re


def workbook(rows):
    output=BytesIO()
    ns="http://schemas.openxmlformats.org"
    rel=ns+"/officeDocument/2006/relationships"
    main=ns+"/spreadsheetml/2006/main"
    mime="application/vnd.openxmlformats-officedocument.spreadsheetml."
    def link(kind,target):
        return f'<Relationships xmlns="{ns}/package/2006/relationships"><Relationship Id="rId1" Type="{rel}/{kind}" Target="{target}"/></Relationships>'
    with ZipFile(output,"w",ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml",f"""<Types xmlns="{ns}/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="{mime}sheet.main+xml"/>
        <Override PartName="/xl/worksheets/sheet1.xml" ContentType="{mime}worksheet+xml"/></Types>""")
        z.writestr("_rels/.rels",link("officeDocument","xl/workbook.xml"))
        z.writestr("xl/_rels/workbook.xml.rels",link("worksheet","worksheets/sheet1.xml"))
        z.writestr("xl/workbook.xml",f'<workbook xmlns="{main}" xmlns:r="{rel}"><sheets><sheet name="NIDAA" sheetId="1" r:id="rId1"/></sheets></workbook>')
        xml=[f'<worksheet xmlns="{main}"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols><col min="1" max="7" width="23" customWidth="1"/></cols><sheetData>']
        for i,row in enumerate(rows,1):
            xml.append(f'<row r="{i}">')
            for j,value in enumerate(row):
                text=escape(re.sub(r"[\x00-\x1f]","",str(value if value is not None else "")))
                xml.append(f'<c r="{chr(65+j)}{i}" t="inlineStr"><is><t>{text}</t></is></c>')
            xml.append('</row>')
        z.writestr("xl/worksheets/sheet1.xml","".join(xml)+"</sheetData></worksheet>")
    return output.getvalue()
