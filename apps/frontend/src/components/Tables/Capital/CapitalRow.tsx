import { useRef, useState, useEffect } from "react";

import { Sparklines, SparklinesLine } from "react-sparklines";

// interfaces
interface IProps {
  item: any;
  index: number;
}

const CapitalRow: React.FC<IProps> = ({ item, index }) => {
  const ref = useRef<any>(null);

  const [color, setColor] = useState<string>("");

  useEffect(() => {
    if (item.status === 1) {
      setColor("green");
    } else {
      setColor("red");
    }
  }, [item.status]);

  return (
    <tr>
      <td>
        <div className="rank accent no-select">#{index}</div>
      </td>
      <td className="nowrap">
        <div
          className="icon cover"
          style={{ backgroundImage: `url('${item.icon}')` }}
        />
        <strong>{item.name}</strong>
      </td>
      <td className="center">
        <strong>
          {item.amount} {item.currency}
        </strong>
      </td>
      <td className="center">
        <strong className={color}>{item.change}</strong>
      </td>
      <td className="center responsive-hide2">{item.weight}</td>
      <td aria-label="chart" className="responsive-hide">
        <div className="line-chart">
          <Sparklines data={item.lineChartData} width={150} height={50}>
            <SparklinesLine style={{ strokeWidth: 4 }} color={color} />
          </Sparklines>
        </div>
      </td>
      <td ref={ref} className="right">
        <span className="gray">Live</span>
      </td>
    </tr>
  );
};

export default CapitalRow;
