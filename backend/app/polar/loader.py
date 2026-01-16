"""Polar file loader supporting Expedition .pol format."""
from typing import List, Optional
from dataclasses import dataclass, field
from pathlib import Path
import logging

logger = logging.getLogger(__name__)


@dataclass
class PolarData:
    """Polar data structure."""
    name: str
    tws_columns: List[float]  # Wind speeds (columns)
    twa_rows: List[float]  # Wind angles (rows)
    speeds: List[List[float]]  # speeds[twa_idx][tws_idx]
    source_format: str = "expedition"
    
    def get_speed(self, twa_idx: int, tws_idx: int) -> float:
        """Get speed for given indices."""
        if 0 <= twa_idx < len(self.speeds) and 0 <= tws_idx < len(self.speeds[twa_idx]):
            return self.speeds[twa_idx][tws_idx]
        return 0.0
    
    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "name": self.name,
            "tws_columns": self.tws_columns,
            "twa_rows": self.twa_rows,
            "speeds": self.speeds,
            "source_format": self.source_format
        }
    
    @classmethod
    def from_dict(cls, data: dict) -> "PolarData":
        """Create from dictionary."""
        return cls(
            name=data.get("name", "Unknown"),
            tws_columns=data["tws_columns"],
            twa_rows=data["twa_rows"],
            speeds=data["speeds"],
            source_format=data.get("source_format", "unknown")
        )


def load_polar_file(file_path: str, name: Optional[str] = None) -> Optional[PolarData]:
    """
    Load a polar file from disk.
    
    Supports:
    - Expedition .pol format
    
    Args:
        file_path: Path to the polar file
        name: Optional name for the polar (defaults to filename)
        
    Returns:
        PolarData object or None if parsing fails
    """
    path = Path(file_path)
    
    if not path.exists():
        logger.error(f"Polar file not found: {file_path}")
        return None
    
    if name is None:
        name = path.stem
    
    content = path.read_text()
    
    # Detect format and parse
    if path.suffix.lower() == '.pol':
        return parse_expedition_pol(content, name)
    else:
        # Try expedition format as default
        return parse_expedition_pol(content, name)


def parse_expedition_pol(content: str, name: str) -> Optional[PolarData]:
    """
    Parse Expedition .pol format.
    
    Format:
    - First row: Header with TWS values (tab or space separated)
    - First column: TWA values
    - Lines starting with ! or # are comments
    - Empty lines are ignored
    
    Example:
        twa/tws	6	8	10	12	14	16	20
        52	4.99	5.76	6.33	6.75	6.95	7.03	7.04
        60	5.25	6.05	6.59	6.98	7.22	7.35	7.44
    """
    try:
        lines = content.strip().split('\n')
        
        # Filter comments and empty lines
        data_lines = []
        for line in lines:
            line = line.strip()
            if line and not line.startswith('!') and not line.startswith('#'):
                data_lines.append(line)
        
        if len(data_lines) < 2:
            logger.error("Polar file has insufficient data")
            return None
        
        # Parse header row for TWS values
        header = data_lines[0]
        header_parts = _split_line(header)
        
        # Skip first cell (usually "twa/tws" or similar label)
        tws_values = []
        for part in header_parts[1:]:
            try:
                tws_values.append(float(part))
            except ValueError:
                continue
        
        if not tws_values:
            logger.error("No valid TWS values found in header")
            return None
        
        # Parse data rows
        twa_values = []
        speeds = []
        
        for line in data_lines[1:]:
            parts = _split_line(line)
            if len(parts) < 2:
                continue
            
            try:
                twa = float(parts[0])
            except ValueError:
                continue
            
            # Parse speeds for this TWA
            row_speeds = []
            for i, part in enumerate(parts[1:]):
                if i >= len(tws_values):
                    break
                try:
                    row_speeds.append(float(part))
                except ValueError:
                    row_speeds.append(0.0)
            
            # Pad with zeros if needed
            while len(row_speeds) < len(tws_values):
                row_speeds.append(0.0)
            
            twa_values.append(twa)
            speeds.append(row_speeds)
        
        if not twa_values or not speeds:
            logger.error("No valid polar data rows found")
            return None
        
        logger.info(f"Loaded polar '{name}': {len(twa_values)} TWA rows, {len(tws_values)} TWS columns")
        
        return PolarData(
            name=name,
            tws_columns=tws_values,
            twa_rows=twa_values,
            speeds=speeds,
            source_format="expedition"
        )
        
    except Exception as e:
        logger.error(f"Error parsing polar file: {e}")
        return None


def _split_line(line: str) -> List[str]:
    """Split a line by tabs, commas, or multiple spaces."""
    # First try tab
    if '\t' in line:
        return [p.strip() for p in line.split('\t') if p.strip()]
    # Then try comma
    if ',' in line:
        return [p.strip() for p in line.split(',') if p.strip()]
    # Fall back to whitespace
    return line.split()
