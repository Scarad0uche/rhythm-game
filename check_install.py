#!/usr/bin/env python3
"""
Quick start guide for the Rhythm Game
Run this to verify everything is installed and working
"""

import sys

def check_dependencies():
    """Check if all required dependencies are installed"""
    print("🔍 Checking dependencies...")
    
    dependencies = {
        'pygame': 'pygame',
        'numpy': 'numpy',
    }
    
    all_good = True
    for name, module in dependencies.items():
        try:
            __import__(module)
            print(f"  ✓ {name} installed")
        except ImportError:
            print(f"  ✗ {name} NOT installed")
            all_good = False
    
    return all_good

def main():
    print("=" * 50)
    print("🎵 RHYTHM GAME - QUICK START GUIDE")
    print("=" * 50)
    print()
    
    if not check_dependencies():
        print()
        print("⚠️  Missing dependencies! Install with:")
        print("   pip install pygame numpy")
        sys.exit(1)
    
    print()
    print("✓ All dependencies installed!")
    print()
    print("🎮 TO PLAY:")
    print("   python main.py")
    print()
    print("📖 CONTROLS:")
    print("   D, F, J, K  - Hit notes in each lane")
    print("   SPACE       - Start/Continue")
    print("   LEFT/RIGHT  - Change difficulty")
    print()
    print("🎯 GOAL:")
    print("   Press keys when notes reach the hit zone!")
    print("   Build your combo and get the highest score!")
    print()
    print("=" * 50)

if __name__ == "__main__":
    main()
