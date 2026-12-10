"""兼容原有的立绘预处理入口。"""
from pathlib import Path
import runpy


def main():
    entry = Path(__file__).resolve().parents[1] / 'src/components/misaka/prepare_assets.py'
    runpy.run_path(str(entry), run_name='__main__')


if __name__ == '__main__':
    main()
